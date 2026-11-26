"""ETOPO1 global relief & ocean depth sampled via NOAA ERDDAP."""

from __future__ import annotations

import csv

from ..core.source import Source, SourceInfo

STRIDE = 5
LAT = (3, 55)
LON = (71, 138)
URL = (
    "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.csv"
    f"?altitude%5B({LAT[0]}):{STRIDE}:({LAT[1]})%5D%5B({LON[0]}):{STRIDE}:({LON[1]})%5D"
)
FILE = f"etopo_cn_lat{LAT[0]}_{LAT[1]}_lon{LON[0]}_{LON[1]}_s{STRIDE}.csv"


class EtopoChina(Source):
    info = SourceInfo(
        id="etopo",
        title="NOAA ETOPO1 全球地形起伏与海深模型",
        publisher="NOAA National Centers for Environmental Information",
        homepage="https://www.ncei.noaa.gov/products/etopo-global-relief-model",
        license="Public domain",
        description="覆盖中国陆域及渤黄东南海（3°N–55°N, 71°E–138°E）高程与海深，采样步长约 9 km。",
        used_for=["六边形平均/最高海拔", "地形起伏度（平原/丘陵/山地/雪峰）", "近海/深海海深", "西北山体光照阴影"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force, timeout=240)

    def process(self) -> dict:
        lat, lon, alt = [], [], []
        with open(self.raw_dir / FILE, encoding="utf-8", newline="") as f:
            rows = csv.reader(f)
            next(rows)
            next(rows)
            for la, lo, al in rows:
                if not al or al == "NaN":
                    continue
                lat.append(round(float(la), 4))
                lon.append(round(float(lo), 4))
                alt.append(int(round(float(al))))
        return {
            "vintage": "ETOPO1, 1 arc-minute, stride 5 (~9 km)",
            "_files": [FILE],
            "lat": lat,
            "lon": lon,
            "alt": alt,
        }
