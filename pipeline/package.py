"""Static bundle packager: creates dist/cnciv-web.zip from web/ + web/data/."""

from __future__ import annotations

import zipfile
from pathlib import Path

from .core.paths import ROOT, WEB


def cmd_package(out_path: Path | None = None) -> Path:
    dest = out_path or (ROOT / "dist" / "cnciv-web.zip")
    dest.parent.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in WEB.rglob("*") if p.is_file())
    with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for p in files:
            z.write(p, arcname=str(p.relative_to(WEB)))
    print(f"packaged {len(files)} static web files -> {dest} ({dest.stat().st_size / 1e6:.2f} MB)")
    return dest
