"""UNESCO World Heritage Sites in China (OpenDataSoft public API)."""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

URL = "https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/records?where=iso_codes%20like%20%27cn%27&limit=100"
FILE = "unesco_whc_cn.json"


class UnescoChina(Source):
    info = SourceInfo(
        id="unesco_whc",
        title="联合国教科文组织中国世界遗产名录",
        publisher="UNESCO World Heritage Centre",
        homepage="https://whc.unesco.org/",
        license="CC BY-SA 3.0 IGO",
        description="官方发布的全部中国世界遗产（文化遗产、自然遗产与文化自然双遗产），含中英文名称、入选年份、坐标及面积。",
        used_for=["中华奇观评选", "区县世界遗产密度与太常内阁榜单"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force)

    def process(self) -> dict:
        raw = json.loads((self.raw_dir / FILE).read_text(encoding="utf-8"))
        sites = []
        for r in raw.get("results", []):
            gp = r.get("geo_point_2d") or {}
            lon = gp.get("lon")
            lat = gp.get("lat")
            if lon is None or lat is None:
                continue
            sites.append({
                "id": str(r.get("id_no") or ""),
                "name_zh": (r.get("name_zh") or r.get("name_en") or "").strip(),
                "name_en": (r.get("name_en") or "").strip(),
                "category": r.get("category") or "Cultural",
                "year": int(r["date_inscribed"]) if str(r.get("date_inscribed", "")).isdigit() else None,
                "area_ha": r.get("area_hectares"),
                "lon": round(float(lon), 5),
                "lat": round(float(lat), 5),
                "desc_zh": (r.get("short_description_zh") or r.get("short_description_en") or "").strip(),
            })
        return {
            "vintage": "UNESCO World Heritage Centre API (61 sites)",
            "_files": [FILE],
            "sites": sites,
        }
