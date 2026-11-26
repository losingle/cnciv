"""WRI Global Power Plant Database (filtered to China)."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo

URL = "https://raw.githubusercontent.com/wri/global-power-plant-database/master/output_database/global_power_plant_database.csv"
FILE = "global_power_plant_database.csv"

FUEL_MAP = {
    "Hydro": "hydro",
    "Nuclear": "nuclear",
    "Coal": "coal_plant",
    "Gas": "gas_plant",
    "Wind": "wind",
    "Solar": "solar",
    "Biomass": "biomass",
    "Oil": "gas_plant",
    "Geothermal": "geothermal",
}


class WriPowerPlants(Source):
    info = SourceInfo(
        id="wri_power",
        title="WRI 全球发电厂数据库（中国子集）",
        publisher="World Resources Institute (WRI)",
        homepage="https://datasets.wri.org/dataset/globalpowerplantdatabase",
        license="CC BY 4.0",
        description="收录中国境内 4,000+ 座主要水电、核电、火电、风电、光伏与气电厂的精确地理坐标、装机容量（MW）与燃料类型。",
        used_for=["六边形能源资源图层", "省/市/区县电力装机结构统计"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force, timeout=180)

    def process(self) -> dict:
        plants = []
        with open(self.raw_dir / FILE, encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.DictReader(f):
                if row.get("country") not in {"CHN", "TWN"}:
                    continue
                try:
                    lat = float(row["latitude"])
                    lon = float(row["longitude"])
                    mw = float(row["capacity_mw"])
                except (TypeError, ValueError):
                    continue
                fuel = row.get("primary_fuel") or "Other"
                ptype = FUEL_MAP.get(fuel)
                if not ptype or mw <= 0:
                    continue
                plants.append({
                    "name": row.get("name", "").strip(),
                    "type": ptype,
                    "fuel": fuel,
                    "mw": round(mw, 1),
                    "lon": round(lon, 5),
                    "lat": round(lat, 5),
                    "owner": (row.get("owner") or "").strip(),
                    "year": row.get("commissioning_year") or "",
                })
        return {
            "vintage": "WRI Global Power Plant Database v1.3.0",
            "_files": [FILE],
            "plants": plants,
        }
