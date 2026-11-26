"""National 5A Tourist Attractions of China (WGS-84)."""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

URL = "https://raw.githubusercontent.com/tuansuwu/china-5a-scenic-areas/main/data/china-5a-scenic-areas.json"
FILE = "china-5a-scenic-areas.json"


class China5AScenic(Source):
    info = SourceInfo(
        id="china_5a",
        title="全国国家 5A 级旅游景区空间名录",
        publisher="文化和旅游部名录 / 开源地理坐标集",
        homepage="https://github.com/tuansuwu/china-5a-scenic-areas",
        license="MIT / Public compilation",
        description="收录全国 350+ 处国家 5A 级旅游景区的中英文名称、所属省市及 WGS-84 精确坐标。",
        used_for=["人文遗产滤镜", "2,844+ 区县 5A 景区统计", "太常内阁与奇观名录"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force)

    def process(self) -> dict:
        raw = json.loads((self.raw_dir / FILE).read_text(encoding="utf-8"))
        items = []
        for r in raw:
            try:
                lon = float(r["longitude"])
                lat = float(r["latitude"])
            except (KeyError, TypeError, ValueError):
                continue
            items.append({
                "name": (r.get("name_zh") or r.get("name_en") or "").strip(),
                "name_en": (r.get("name_en") or "").strip(),
                "province": (r.get("province_zh") or "").strip(),
                "city": (r.get("city_zh") or "").strip(),
                "lon": round(lon, 5),
                "lat": round(lat, 5),
            })
        return {
            "vintage": "National 5A Scenic Areas (373 entries)",
            "_files": [FILE],
            "sites": items,
        }
