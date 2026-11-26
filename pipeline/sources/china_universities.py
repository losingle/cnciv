"""China Universities directory with BD-09 -> WGS-84 coordinate conversion."""

from __future__ import annotations

import json

from ..core.geo import bd09_to_wgs84
from ..core.source import Source, SourceInfo

URL = "https://raw.githubusercontent.com/ZsTs119/china-university-database/main/public/%E5%A4%A7%E5%AD%A6.json"
FILE = "china_universities.json"


class ChinaUniversities(Source):
    info = SourceInfo(
        id="china_universities",
        title="全国高等院校空间分布库（含多校区）",
        publisher="教育部公开名单 / ZsTs119 坐标整理库",
        homepage="https://github.com/ZsTs119/china-university-database",
        license="MIT",
        description="包含全国 8,000+ 条高校及分校区记录，经 BD-09 → GCJ-02 → WGS-84 严格纠偏后落位至六边形网格与区县。",
        used_for=["高校聚集度滤镜", "2,844+ 区县高校数量", "国子监内阁与顶尖学府奇观定位"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force)

    def process(self) -> dict:
        raw = json.loads((self.raw_dir / FILE).read_text(encoding="utf-8"))
        items = []
        for r in raw:
            loc = r.get("location") or {}
            try:
                bd_lon = float(loc["lng"])
                bd_lat = float(loc["lat"])
            except (KeyError, TypeError, ValueError):
                continue
            lon, lat = bd09_to_wgs84(bd_lon, bd_lat)
            if not (72.0 <= lon <= 136.0 and 18.0 <= lat <= 54.0):
                continue
            items.append({
                "name": (r.get("name") or "").strip(),
                "province": (r.get("province") or "").strip(),
                "city": (r.get("city") or "").strip(),
                "area": (r.get("area") or "").strip(),
                "lon": round(lon, 5),
                "lat": round(lat, 5),
            })
        return {
            "vintage": "China Universities spatial database (BD-09 -> WGS-84)",
            "_files": [FILE],
            "sites": items,
        }
