"""NASA VIIRS Black Marble Nighttime Lights via GIBS WMS."""

from __future__ import annotations

from ..core.raster import read_png_rgba
from ..core.source import Source, SourceInfo

BBOX = (18.0, 73.0, 54.0, 136.0)
WIDTH, HEIGHT = 2520, 1440  # 0.025° (~2.5 km)
URL = (
    "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
    "?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
    "&LAYERS=VIIRS_Black_Marble"
    f"&CRS=EPSG:4326&BBOX={int(BBOX[0])},{int(BBOX[1])},{int(BBOX[2])},{int(BBOX[3])}"
    f"&WIDTH={WIDTH}&HEIGHT={HEIGHT}&FORMAT=image/png"
)
FILE = "viirs_black_marble_cn.png"


class ViirsNightlights(Source):
    info = SourceInfo(
        id="viirs_nightlights",
        title="NASA VIIRS Black Marble 夜间灯光遥感",
        publisher="NASA Earth Observatory / GIBS",
        homepage="https://blackmarble.gsfc.nasa.gov/",
        license="Public domain (NASA Earthdata)",
        description="高分辨率夜间灯光辐射亮度栅格（0.025°），直接反映各区县真实人类活动强度、城镇集聚与经济活力，并作为省级/地级 GDP 向 2,844+ 区县守恒降尺度的核心空间权重之一。",
        used_for=["夜间灯光活力滤镜", "2,844+ 区县经济活力评估与 GDP 降尺度权重"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL, FILE, force=force, expect_binary=True, timeout=180)

    def process(self) -> dict:
        w, h, rgba = read_png_rgba(self.raw_dir / FILE)
        lat_min, lon_min, lat_max, lon_max = BBOX
        dlon = (lon_max - lon_min) / w
        dlat = -(lat_max - lat_min) / h

        # Luminance 0..255 encoded compactly as 2-hex chars per pixel per row
        rows = []
        for y in range(h):
            base = y * w * 4
            row = bytearray(w)
            for x in range(w):
                p = base + x * 4
                # Perceived luminance from Black Marble RGB
                lum = int(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2])
                row[x] = lum
            rows.append(row.hex())

        return {
            "vintage": "NASA VIIRS Black Marble (~2.5 km)",
            "_files": [FILE],
            "lon0": lon_min,
            "lat0": lat_max,
            "dlon": dlon,
            "dlat": dlat,
            "width": w,
            "height": h,
            "rows_hex": rows,
        }
