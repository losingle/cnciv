"""WorldPop 1km UN-Adjusted China population GeoTIFFs (2015 & 2020)."""

from __future__ import annotations

import math
import zlib
from pathlib import Path

from ..core.paths import INTERIM
from ..core.raster import read_geotiff
from ..core.source import Source, SourceInfo

URL_2020 = "https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/2020/CHN/chn_ppp_2020_1km_Aggregated_UNadj.tif"
URL_2015 = "https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/2015/CHN/chn_ppp_2015_1km_Aggregated_UNadj.tif"
FILE_2020 = "chn_ppp_2020_1km_Aggregated_UNadj.tif"
FILE_2015 = "chn_ppp_2015_1km_Aggregated_UNadj.tif"


class WorldPopChina(Source):
    info = SourceInfo(
        id="worldpop",
        title="WorldPop 1km UN 校准中国人口空间分布 (2015 & 2020)",
        publisher="WorldPop / University of Southampton",
        homepage="https://www.worldpop.org/",
        license="CC BY 4.0",
        description="基于联合国校准人口总量的 1 km 分辨率中国人口分布 GeoTIFF 栅格（2015 与 2020 两期），用于精确聚合并计算 2,844+ 区县及 25 km 六边形网格的常住人口、密度与 5 年人口增速。",
        used_for=["六边形人口密度滤镜", "2,844+ 区县人口与 2015-2020 人口增速", "区县经济模型空间权重"],
    )

    def fetch(self, force: bool = False) -> None:
        self.download(URL_2020, FILE_2020, force=force, expect_binary=True, timeout=300)
        self.download(URL_2015, FILE_2015, force=force, expect_binary=True, timeout=300)

    def process(self) -> dict:
        meta = {}
        INTERIM.mkdir(parents=True, exist_ok=True)
        for yr, fn in (("2020", FILE_2020), ("2015", FILE_2015)):
            r = read_geotiff(self.raw_dir / fn)
            # Normalize nodata/negatives to -1.0f so builders can load raw float32 memoryview in <0.2s
            import struct

            arr = bytearray(r.width * r.height * 4)
            mv_out = memoryview(arr).cast("f")
            nd = r.nodata
            tot = 0.0
            valid = 0
            for idx, v in enumerate(r.values):
                if v >= 0.0 and math.isfinite(v) and (nd is None or abs(v - nd) > 1e-3):
                    mv_out[idx] = v
                    tot += v
                    valid += 1
                else:
                    mv_out[idx] = -1.0
            bin_name = f"_worldpop_{yr}.f32z"
            (INTERIM / bin_name).write_bytes(zlib.compress(bytes(arr), level=3))
            meta[yr] = {
                "bin": bin_name,
                "width": r.width,
                "height": r.height,
                "lon0": r.lon0,
                "lat0": r.lat0,
                "dlon": r.dlon,
                "dlat": r.dlat,
                "valid_pixels": valid,
                "total_pop": round(tot),
            }
            print(f"    worldpop {yr}: {r.width}x{r.height}, total={tot:,.0f}")
        return {
            "vintage": "WorldPop UN-adjusted 1km (2015 & 2020)",
            "_files": [FILE_2020, FILE_2015],
            "grids": meta,
        }
