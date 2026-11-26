"""Project directory constants."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
RAW = DATA / "raw"
INTERIM = DATA / "interim"
REFERENCE = ROOT / "pipeline" / "reference"
WEB = ROOT / "web"
WEB_DATA = WEB / "data"
