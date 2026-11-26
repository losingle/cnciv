"""GeoNames China gazetteer via cities15000.zip (place names, coordinates, elevation, population)."""

from __future__ import annotations

import csv
import io
import zipfile

from ..core.source import Source, SourceInfo

URL = "https://download.geonames.org/export/dump/cities15000.zip"
FILE = "cities15000.zip"


class GeoNamesChina(Source):
    info = SourceInfo(
        id="geonames_cn",
        title="GeoNames 中国主要城市与县城坐标库",
        publisher="GeoNames",
        homepage="https://www.geonames.org/",
        license="CC BY 4.0",
        description="包含中国（含港澳台）主要地级市、县级市及万人以上城镇的中英文标准译名、经纬度坐标与人口参考。",
        used_for=["地名英文对照与拼音检索补充", "城市中心点交叉校验"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force, expect_binary=True, timeout=120)

    def process(self) -> dict:
        places = {}
        with zipfile.ZipFile(self.raw_dir / FILE) as z:
            with z.open("cities15000.txt") as raw:
                reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8", errors="replace"), delimiter="\t")
                for row in reader:
                    if len(row) < 15 or row[8] not in {"CN", "HK", "MO", "TW"}:
                        continue
                    fclass, fcode = row[6], row[7]
                    pop = int(row[14]) if row[14].isdigit() else 0
                    if pop < 50000 and fcode not in {"PPLC", "PPLA", "PPLA2"}:
                        continue
                    places[row[0]] = {
                        "name": row[1],
                        "alt": row[3],
                        "lat": round(float(row[4]), 5),
                        "lon": round(float(row[5]), 5),
                        "fcode": fcode,
                        "pop": pop,
                    }
        return {
            "vintage": "GeoNames cities15000 (CN/HK/MO/TW subset)",
            "_files": [FILE],
            "places": places,
        }
