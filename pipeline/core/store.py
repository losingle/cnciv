"""Atomic JSON IO and interim payload helpers."""

from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .paths import INTERIM, WEB_DATA


def atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def write_json(path: Path, obj: Any, *, compact: bool = True) -> None:
    if compact:
        text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(obj, ensure_ascii=False, indent=2)
    atomic_write_text(path, text)


def save_interim(name: str, data: Any, *, vintage: str | None = None) -> Path:
    files = data.pop("_files", None) if isinstance(data, dict) else None
    payload = {
        "id": name,
        "vintage": vintage,
        "files": files or [],
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data": data,
    }
    out = INTERIM / f"{name}.json"
    write_json(out, payload, compact=True)
    return out


def load_interim_payload(name: str) -> dict[str, Any]:
    path = INTERIM / f"{name}.json"
    return json.loads(path.read_text(encoding="utf-8"))


def load_interim(name: str) -> Any:
    return load_interim_payload(name)["data"]


def write_web(filename: str, obj: Any) -> Path:
    out = WEB_DATA / filename
    write_json(out, obj, compact=True)
    return out
