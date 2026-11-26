"""MODIS IGBP Annual Land Cover via NASA GIBS WMS (pure stdlib PNG decoder)."""

from __future__ import annotations

from ..core.raster import read_png_rgba
from ..core.source import Source, SourceInfo

YEAR = 2022
BBOX = (18.0, 73.0, 54.0, 136.0)  # lat_min, lon_min, lat_max, lon_max
WIDTH, HEIGHT = 3150, 1800  # 0.02° (~2 km) pixels
URL = (
    "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
    "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
    "&LAYERS=MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual"
    f"&CRS=EPSG:4326&BBOX={int(BBOX[0])},{int(BBOX[1])},{int(BBOX[2])},{int(BBOX[3])}"
    f"&WIDTH={WIDTH}&HEIGHT={HEIGHT}&FORMAT=image/png&TIME={YEAR}-01-01"
)
FILE = f"modis_igbp_{YEAR}_cn_2km.png"

# Verified discrete NASA GIBS MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual RGB palette -> 1-char code:
#  w=water, e=evergreen_forest, d=deciduous_forest, x=mixed_forest, s=shrub,
#  g=grassland, p=pasture/savanna, c=cropland, v=wetland, u=urban, b=barren, i=ice
RGB_CHAR = {
    (134, 202, 227): "w",  # #86cae3 Water
    (33, 138, 33): "e",    # #218a21 Evergreen Needleleaf Forest
    (49, 204, 49): "e",    # #31cc31 Evergreen Broadleaf Forest
    (152, 204, 49): "d",   # #98cc31 Deciduous Needleleaf Forest
    (150, 250, 150): "d",  # #96fa96 Deciduous Broadleaf Forest
    (141, 186, 141): "x",  # #8dba8d Mixed Forests
    (186, 141, 141): "s",  # #ba8d8d Closed Shrublands
    (245, 222, 179): "s",  # #f5deb3 Open Shrublands
    (218, 235, 157): "p",  # #daeb9d Woody Savannas
    (153, 147, 86): "p",   # #999356 Savannas
    (240, 185, 103): "g",  # #f0b967 Grasslands
    (71, 131, 181): "v",   # #4783b5 Permanent Wetlands
    (250, 239, 115): "c",  # #faef73 Croplands
    (255, 0, 0): "u",      # #ff0000 Urban & Built-up
    (255, 213, 0): "c",    # #ffd500 Cropland/Natural Vegetation Mosaic
    (255, 255, 255): "i",  # #ffffff Snow & Ice
    (191, 191, 189): "b",  # #bfbfbd Barren / Sparsely Vegetated
}


class ModisLandCover(Source):
    info = SourceInfo(
        id="modis_landcover",
        title=f"NASA MODIS IGBP 全球地表覆盖 ({YEAR}, ~2 km)",
        publisher="NASA EOSDIS / GIBS (MCD12Q1)",
        homepage="https://earthdata.nasa.gov/gibs",
        license="Public domain (NASA Earthdata)",
        description="基于 Terra/Aqua 卫星 MCD12Q1 年尺度 IGBP 分类产品，覆盖中国全境约 2 km 栅格，用于统计每个六边形与区县的林地、耕地、草原、灌丛、湿地、城镇与荒漠冰雪比例。",
        used_for=["六边形生物群系分类", "区县林地/耕地/城镇占比", "青绿山水纹理与地貌分布"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force, expect_binary=True, timeout=180)

    def process(self) -> dict:
        w, h, rgba = read_png_rgba(self.raw_dir / FILE)
        lat_min, lon_min, lat_max, lon_max = BBOX
        dlon = (lon_max - lon_min) / w
        dlat = -(lat_max - lat_min) / h

        # Precompute nearest palette lookup for unexpected edge pixels
        palette = list(RGB_CHAR.items())
        cache: dict[tuple[int, int, int], str] = {rgb: ch for rgb, ch in palette}

        def classify(r: int, g: int, b: int) -> str:
            key = (r, g, b)
            ch = cache.get(key)
            if ch is None:
                ch = min(palette, key=lambda kv: (kv[0][0] - r) ** 2 + (kv[0][1] - g) ** 2 + (kv[0][2] - b) ** 2)[1]
                cache[key] = ch
            return ch

        rows = []
        for y in range(h):
            base = y * w * 4
            row_chars = []
            for x in range(w):
                p = base + x * 4
                if rgba[p + 3] == 0:
                    row_chars.append(".")
                else:
                    row_chars.append(classify(rgba[p], rgba[p + 1], rgba[p + 2]))
            rows.append("".join(row_chars))

        return {
            "vintage": f"NASA MODIS MCD12Q1 IGBP {YEAR} (0.02° / ~2 km)",
            "_files": [FILE],
            "lon0": lon_min,
            "lat0": lat_max,
            "dlon": dlon,
            "dlat": dlat,
            "width": w,
            "height": h,
            "rows": rows,
        }
