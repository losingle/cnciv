"""Natural Earth 1:50m (neighboring land, lakes) and 1:10m (rivers, roads, railroads)."""

from __future__ import annotations

from ..core.geo import bbox_intersects, geojson_lines, geojson_rings, load_geojson
from ..core.source import Source, SourceInfo

TAG = "v5.1.2"
BASE = f"https://raw.githubusercontent.com/nvkelso/natural-earth-vector/{TAG}/geojson"
BBOX = (66.0, 2.0, 142.0, 56.0)
CHINA_EXCLUDE_ADM0 = {"CHN", "TWN", "HKG", "MAC"}


class NaturalEarth(Source):
    info = SourceInfo(
        id="natural_earth",
        title="Natural Earth 1:50m / 1:10m 基础地理矢量",
        publisher="Natural Earth",
        homepage="https://www.naturalearthdata.com/",
        license="Public domain",
        description="提供周边邻国轮廓（用于域外淡墨烟岚背景）、大型湖泊、主要江河水系以及区域路网参考线（版本 v5.1.2）。",
        used_for=["域外邻国背景", "大型湖泊", "中华主要水系", "公路与普铁辅助线网"],
    )

    FILES = [
        "ne_50m_admin_0_countries.geojson",
        "ne_50m_lakes.geojson",
        "ne_10m_rivers_lake_centerlines.geojson",
        "ne_10m_roads.geojson",
        "ne_10m_railroads.geojson",
    ]

    def fetch(self, force: bool = False) -> None:
        for fn in self.FILES:
            self.download(f"{BASE}/{fn}", f"{TAG}/{fn}", force=force, timeout=240)

    def process(self) -> dict:
        countries = []
        for f in load_geojson(self.raw_dir / TAG / "ne_50m_admin_0_countries.geojson"):
            adm0 = f["properties"].get("ADM0_A3")
            if adm0 in CHINA_EXCLUDE_ADM0:
                continue
            rings = [r for r in geojson_rings(f.get("geometry"), 4) if bbox_intersects(r, BBOX)]
            if rings:
                countries.append({"name": f["properties"].get("ADMIN", ""), "adm0": adm0, "rings": rings})

        lakes = []
        for f in load_geojson(self.raw_dir / TAG / "ne_50m_lakes.geojson"):
            rings = geojson_rings(f.get("geometry"), 4)
            if rings and bbox_intersects(rings[0], BBOX):
                lakes.append({"name": f["properties"].get("name") or "", "rings": rings})

        rivers = []
        for f in load_geojson(self.raw_dir / TAG / "ne_10m_rivers_lake_centerlines.geojson"):
            p = f["properties"]
            for line in geojson_lines(f.get("geometry"), 4):
                if bbox_intersects(line, BBOX):
                    rivers.append({
                        "name": p.get("name") or "",
                        "name_zh": p.get("name_zh") or p.get("name_zht") or "",
                        "rank": int(p.get("scalerank") or 8),
                        "featurecla": p.get("featurecla") or "",
                        "line": line,
                    })

        roads = []
        for f in load_geojson(self.raw_dir / TAG / "ne_10m_roads.geojson"):
            p = f["properties"]
            if p.get("featurecla") == "Ferry" or p.get("type") == "Ferry Route":
                continue
            lines = [ln for ln in geojson_lines(f.get("geometry"), 4) if bbox_intersects(ln, BBOX)]
            if lines:
                roads.append({
                    "type": p.get("type") or "",
                    "expressway": 1 if p.get("expressway") == 1 else 0,
                    "scalerank": int(p.get("scalerank") or 6),
                    "lines": lines,
                })

        rail = []
        for f in load_geojson(self.raw_dir / TAG / "ne_10m_railroads.geojson"):
            p = f["properties"]
            lines = [ln for ln in geojson_lines(f.get("geometry"), 4) if bbox_intersects(ln, BBOX)]
            if lines:
                rail.append({
                    "scalerank": int(p.get("scalerank") or 6),
                    "category": p.get("category") or "",
                    "lines": lines,
                })

        return {
            "vintage": f"Natural Earth {TAG}",
            "_files": [f"{TAG}/{fn}" for fn in self.FILES],
            "countries": countries,
            "lakes": lakes,
            "rivers": rivers,
            "roads": roads,
            "rail": rail,
        }
