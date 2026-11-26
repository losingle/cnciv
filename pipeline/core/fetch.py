"""Cached HTTP downloads with retries, concurrency, offline guard and SHA-256 provenance."""

from __future__ import annotations

import hashlib
import http.client
import json
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Iterable

from .paths import RAW
from .store import atomic_write_text

USER_AGENT = "cnciv/0.1 (China open-data hex cartography pipeline; stdlib)"
OFFLINE = False
RETRIES = 4
BACKOFF = 1.5

_MANIFEST_LOCK = threading.Lock()
_ORIG_GETADDRINFO = socket.getaddrinfo


def _ipv4_first_getaddrinfo(*args, **kwargs):
    rows = _ORIG_GETADDRINFO(*args, **kwargs)
    return sorted(rows, key=lambda r: 0 if r[0] == socket.AF_INET else 1)


socket.getaddrinfo = _ipv4_first_getaddrinfo


class OfflineError(RuntimeError):
    """Raised when network access is required under --offline."""


class UnexpectedContentError(RuntimeError):
    """Raised when an HTML error page is returned where binary/data was expected."""


def _request(url: str, method: str = "GET", headers: dict[str, str] | None = None) -> urllib.request.Request:
    hdrs = {"User-Agent": USER_AGENT, **(headers or {})}
    return urllib.request.Request(url, method=method, headers=hdrs)


def _retryable(exc: BaseException) -> bool:
    if isinstance(exc, urllib.error.HTTPError):
        return exc.code == 429 or exc.code >= 500
    return isinstance(exc, (urllib.error.URLError, TimeoutError, ConnectionError, http.client.HTTPException))


def manifest_path(source_id: str) -> Path:
    return RAW / source_id / "manifest.json"


def read_manifest(source_id: str) -> dict:
    p = manifest_path(source_id)
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


def _record_manifest(source_id: str, rel_path: str, entry: dict) -> None:
    with _MANIFEST_LOCK:
        manifest = read_manifest(source_id)
        manifest[rel_path] = entry
        atomic_write_text(manifest_path(source_id), json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True))


def _fetch_to(url: str, tmp: Path, timeout: int, headers: dict[str, str] | None, expect_binary: bool) -> tuple[str, int]:
    digest = hashlib.sha256()
    size = 0
    sock_timeout = max(20, min(timeout, 45))
    with urllib.request.urlopen(_request(url, headers=headers), timeout=sock_timeout) as resp:
        ctype = (resp.headers.get("Content-Type") or "").lower()
        length = resp.headers.get("Content-Length")
        identity = not resp.headers.get("Content-Encoding")
        if expect_binary and "text/html" in ctype:
            raise UnexpectedContentError(f"{url} returned HTML ({ctype}) instead of binary data")
        with open(tmp, "wb") as out:
            while chunk := resp.read(65536):
                out.write(chunk)
                digest.update(chunk)
                size += len(chunk)
    if length and identity and length.strip().isdigit() and size != int(length):
        raise ConnectionError(f"short read: got {size} of {length} bytes from {url}")
    return digest.hexdigest(), size


def _fetch_via_curl(url: str, tmp: Path, timeout: int, headers: dict[str, str] | None) -> tuple[str, int] | None:
    curl = shutil.which("curl.exe") or shutil.which("curl")
    if not curl:
        return None
    cmd = [curl, "-4", "-fSL", "--connect-timeout", "15", "--max-time", str(max(60, timeout)), "-A", USER_AGENT]
    for k, v in (headers or {}).items():
        cmd.extend(["-H", f"{k}: {v}"])
    cmd.extend(["-o", str(tmp), url])
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not tmp.exists() or tmp.stat().st_size == 0:
        return None
    h = hashlib.sha256()
    size = 0
    with open(tmp, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
            size += len(chunk)
    return h.hexdigest(), size


def download(
    source_id: str,
    url: str,
    rel_path: str,
    *,
    force: bool = False,
    timeout: int = 180,
    headers: dict[str, str] | None = None,
    expect_binary: bool = False,
    quiet: bool = False,
) -> Path:
    dest = RAW / source_id / rel_path
    if dest.exists() and dest.stat().st_size > 0 and not force:
        return dest
    if OFFLINE:
        raise OfflineError(f"--offline: {source_id}/{rel_path} is missing from cache ({url})")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(f".{dest.name}.{threading.get_ident()}.part")
    if not quiet:
        print(f"    ↓ {url}", flush=True)
    for attempt in range(1, RETRIES + 1):
        try:
            sha, size = _fetch_to(url, tmp, timeout, headers, expect_binary)
            break
        except BaseException as exc:
            tmp.unlink(missing_ok=True)
            if attempt >= 2:
                curl_res = _fetch_via_curl(url, tmp, timeout, headers)
                if curl_res is not None:
                    sha, size = curl_res
                    break
            if attempt == RETRIES or not _retryable(exc):
                raise
            if isinstance(exc, urllib.error.HTTPError):
                exc.close()
            wait = BACKOFF * (2 ** (attempt - 1))
            if not quiet:
                print(f"      attempt {attempt} failed ({exc}); retrying in {wait:.1f}s", flush=True)
            time.sleep(wait)
            if isinstance(exc, urllib.error.HTTPError):
                exc.close()
            wait = BACKOFF * (2 ** (attempt - 1))
            if not quiet:
                print(f"      attempt {attempt} failed ({exc}); retrying in {wait:.1f}s")
            time.sleep(wait)
    tmp.replace(dest)
    _record_manifest(
        source_id,
        rel_path,
        {
            "url": url,
            "sha256": sha,
            "bytes": size,
            "retrieved": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        },
    )
    if not quiet and size >= 100_000:
        print(f"      {size / 1e6:.2f} MB")
    return dest


def download_many(
    source_id: str,
    items: Iterable[tuple[str, str]],
    *,
    force: bool = False,
    max_workers: int = 12,
    timeout: int = 60,
    allow_404: bool = False,
) -> dict[str, Path | None]:
    """Download multiple (url, rel_path) items concurrently while safely serializing manifest writes."""
    pending = list(items)
    results: dict[str, Path | None] = {}
    if not pending:
        return results

    def _one(url: str, rel: str) -> tuple[str, Path | None]:
        try:
            p = download(source_id, url, rel, force=force, timeout=timeout, quiet=True)
            return rel, p
        except urllib.error.HTTPError as e:
            if allow_404 and e.code == 404:
                return rel, None
            raise

    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        futs = [pool.submit(_one, u, r) for u, r in pending]
        for fut in as_completed(futs):
            rel, path = fut.result()
            results[rel] = path
    return results


def discard(source_id: str, rel_path: str) -> None:
    (RAW / source_id / rel_path).unlink(missing_ok=True)
    with _MANIFEST_LOCK:
        manifest = read_manifest(source_id)
        if manifest.pop(rel_path, None) is not None:
            atomic_write_text(manifest_path(source_id), json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True))
