"""NASA MERRA-2 2m Air Temperature (Jan & Jul) via GIBS WMS + XML colormap lookup."""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET

from ..core.raster import read_png_rgba
from ..core.source import Source, SourceInfo

BBOX = (18.0, 73.0, 54.0, 136.0)
WIDTH, HEIGHT = 1260, 720
BASE_WMS = (
    "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
    "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
    "&LAYERS=MERRA2_2m_Air_Temperature_Monthly"
    f"&CRS=EPSG:4326&BBOX={int(BBOX[0])},{int(BBOX[1])},{int(BBOX[2])},{int(BBOX[3])}"
    f"&WIDTH={WIDTH}&HEIGHT={HEIGHT}&FORMAT=image/png"
)
COLORMAP_URL = "https://gibs.earthdata.nasa.gov/colormaps/v1.3/MERRA2_2m_Air_Temperature_Monthly.xml"
DATES = {"jan": "2023-01-01", "jul": "2023-07-01"}


def _parse_colormap(xml_bytes: bytes) -> list[tuple[tuple[int, int, int], float]]:
    root = ET.fromstring(xml_bytes)
    entries = []
    for el in root.iter("ColorMapEntry"):
        if el.get("nodata") == "true" or el.get("transparent") == "true":
            continue
        rgb_str = el.get("rgb", "")
        val_str = el.get("value") or el.get("sourceValue") or ""
        nums = re.findall(r"[-+]?\d*\.?\d+", val_str)
        if not rgb_str or not nums:
            continue
        r, g, b = map(int, rgb_str.split(","))
        if len(nums) >= 2:
            k = (float(nums[0]) + float(nums[1])) / 2.0
        else:
            k = float(nums[0]) - 2.0 if "-INF" in val_str else float(nums[0]) + 2.0
        entries.append(((r, g, b), round(k - 273.15, 1)))  # Kelvin -> Celsius
    return entries


class GibsClimate(Source):
    info = SourceInfo(
        id="gibs_climate",
        title="NASA MERRA-2 地表 2 米月均气温 (2023 年 1 月 & 7 月)",
        publisher="NASA GMAO / GIBS",
        homepage="https://gmao.gsfc.nasa.gov/reanalysis/MERRA-2/",
        license="Public domain (NASA Earthdata)",
        description="基于 MERRA-2 再分析数据的 1 月（隆冬）和 7 月（盛夏）地表 2 米月均气温栅格，通过官方色表精确反演为摄氏度（°C），计算年均温与冬夏温差。",
        used_for=["年均气温与气候滤镜", "区县气候特征（年均温、冬夏温差）"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(COLORMAP_URL, "merra2_temp_colormap.xml", force=force)
        for tag, dt in DATES.items():
            self.download(f"{BASE_WMS}&TIME={dt}", f"merra2_temp_{tag}.png", force=force, expect_binary=True)

    def process(self) -> dict:
        cm = _parse_colormap((self.raw_dir / "merra2_temp_colormap.xml").read_bytes())
        cache: dict[tuple[int, int, int], float] = {rgb: c for rgb, c in cm}

        def rgb_to_c(r: int, g: int, b: int) -> float:
            key = (r, g, b)
            v = cache.get(key)
            if v is None:
                v = min(cm, key=lambda it: (it[0][0] - r) ** 2 + (it[0][1] - g) ** 2 + (it[0][2] - b) ** 2)[1]
                cache[key] = v
            return v

        def decode_grid(fn: str) -> list[list[float | None]]:
            w, h, rgba = read_png_rgba(self.raw_dir / fn)
            grid = []
            for y in range(h):
                row = []
                base = y * w * 4
                for x in range(w):
                    p = base + x * 4
                    row.append(None if rgba[p + 3] == 0 else rgb_to_c(rgba[p], rgba[p + 1], rgba[p + 2]))
                grid.append(row)
            return grid

        jan = decode_grid("merra2_temp_jan.png")
        jul = decode_grid("merra2_temp_jul.png")
        lat_min, lon_min, lat_max, lon_max = BBOX
        return {
            "vintage": "NASA MERRA-2 Monthly 2m Air Temp (2023-01 & 2023-07)",
            "_files": ["merra2_temp_colormap.xml", "merra2_temp_jan.png", "merra2_temp_jul.png"],
            "lon0": lon_min,
            "lat0": lat_max,
            "dlon": (lon_max - lon_min) / WIDTH,
            "dlat": -(lat_max - lat_min) / HEIGHT,
            "width": WIDTH,
            "height": HEIGHT,
            "jan": jan,
            "jul": jul,
        }
