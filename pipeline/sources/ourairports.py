"""OurAirports global airport directory (China, HK, MO, TW)."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo

URL = "https://davidmegginson.github.io/ourairports-data/airports.csv"
FILE = "airports.csv"


class OurAirportsChina(Source):
    info = SourceInfo(
        id="ourairports",
        title="OurAirports 中国民航运输机场坐标集",
        publisher="OurAirports",
        homepage="https://ourairports.com/data/",
        license="Public domain",
        description="包含中国大陆及港澳台所有大中型民用运输机场的精确坐标、IATA/ICAO 代码与跑道标高。",
        used_for=["地图空港图标层", "2,844+ 区县机场数量统计"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force, timeout=180)

    def process(self) -> dict:
        airports = []
        with open(self.raw_dir / FILE, encoding="utf-8", errors="replace", newline="") as f:
            for row in csv.DictReader(f):
                if row.get("iso_country") not in {"CN", "HK", "MO", "TW"}:
                    continue
                atype = row.get("type")
                if atype not in {"large_airport", "medium_airport"}:
                    continue
                if row.get("scheduled_service") != "yes" and not row.get("iata_code"):
                    continue
                try:
                    lat = float(row["latitude_deg"])
                    lon = float(row["longitude_deg"])
                except (TypeError, ValueError):
                    continue
                airports.append({
                    "name": row.get("name", "").strip(),
                    "iata": row.get("iata_code", "").strip(),
                    "icao": row.get("ident", "").strip(),
                    "type": atype,
                    "city": row.get("municipality", "").strip(),
                    "lon": round(lon, 5),
                    "lat": round(lat, 5),
                    "elev_ft": int(float(row["elevation_ft"])) if row.get("elevation_ft") else None,
                })
        return {
            "vintage": "OurAirports (live open dump)",
            "_files": [FILE],
            "airports": airports,
        }
