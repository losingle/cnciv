"""Lenses builder: 18 quantitative hex-grid lenses across 6 Chinese groups with 2-98% quantile domains."""

from __future__ import annotations

import math

from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web

REQUIRES = [
    "_world",
    "_hex_rasters",
    "_provinces",
    "_cities",
    "_counties",
    "wri_power",
    "china_5a",
    "china_universities",
    "unesco_whc",
    "china_official_stats",
]
PRODUCES = ["lenses.json"]

GROUPS = [
    {"id": "demo", "label": "民生人口", "icon": "👥"},
    {"id": "econ", "label": "经济产值", "icon": "🪙"},
    {"id": "sci", "label": "科教文卫", "icon": "🔭"},
    {"id": "land", "label": "疆域山川", "icon": "🏔️"},
    {"id": "clim", "label": "气候物候", "icon": "🌡️"},
    {"id": "infra", "label": "能源基建", "icon": "⚡"},
]


def _quantile(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return 0.0
    pos = max(0.0, min(len(sorted_vals) - 1, q * (len(sorted_vals) - 1)))
    lo = int(math.floor(pos))
    hi = min(len(sorted_vals) - 1, lo + 1)
    frac = pos - lo
    return sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac


def _hex_kernel_counts(grid: HexGrid, proj, points: list[tuple[float, float, float]], owner: list[int]) -> list[float]:
    raw = [0.0] * grid.size
    for lon, lat, w in points:
        x, y = proj(lon, lat)
        hc = grid.cell_at(x, y)
        if 0 <= hc < grid.size and owner[hc] >= 0:
            raw[hc] += w
    # Mild 1-ring smoothing so adjacent districts register neighborhood concentration
    out = [0.0] * grid.size
    for i in range(grid.size):
        if owner[i] < 0:
            continue
        v = raw[i]
        for nb in grid.neighbours(i):
            if owner[nb] >= 0:
                v += 0.32 * raw[nb]
        out[i] = round(v, 2)
    return out


def build() -> None:
    world = load_interim("_world")
    hr = load_interim("_hex_rasters")
    provs_data = load_interim("_provinces")
    cities_data = load_interim("_cities")
    counties_data = load_interim("_counties")["counties"]
    plants = load_interim("wri_power")["plants"]
    sites_5a = load_interim("china_5a")["sites"]
    unis = load_interim("china_universities")["sites"]
    unesco = load_interim("unesco_whc")["sites"]

    from ..core.geo import MapProjection

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    n_cells = grid.size
    hex_area = grid.cell_area_km2
    owner = world["owner"]
    county_arr = world["county"]
    provs = provs_data["provinces"]
    city_by_ad = {c["adcode"]: c for c in cities_data["cities"]}

    # Provincial population scale (official 2024 vs WorldPop 2020 raw per prov)
    prov_pop_scale = []
    for p in provs:
        wp = max(1.0, p["pop_2020_worldpop"])
        prov_pop_scale.append((p["pop_10k"] * 10000.0) / wp)

    # Precompute county weights per hex for GDP density projection onto hexes
    # Sum county hex raw weight across each county's hexes so county GDP distributes cleanly over land hexes
    county_hex_wts: dict[int, float] = {}
    cell_raw_wt = [0.0] * n_cells
    for idx in range(n_cells):
        if owner[idx] < 0:
            continue
        nl = hr["nl"][idx] or 0.0
        wp = hr["wp20"][idx] or 0.0
        w = max(0.05, 0.65 * ((nl / 10.0) ** 1.15) + 0.35 * (wp / 10000.0))
        cell_raw_wt[idx] = w
        ci = county_arr[idx]
        if ci >= 0:
            county_hex_wts[ci] = county_hex_wts.get(ci, 0.0) + w

    # Spatial kernels
    uni_kernel = _hex_kernel_counts(grid, proj, [(u["lon"], u["lat"], 1.0) for u in unis], owner)
    her_pts = [(u["lon"], u["lat"], 3.0) for u in unesco] + [(s["lon"], s["lat"], 1.0) for s in sites_5a]
    her_kernel = _hex_kernel_counts(grid, proj, her_pts, owner)

    clean_types = {"hydro", "nuclear", "wind", "solar", "biomass", "geothermal"}
    pwr_total = _hex_kernel_counts(grid, proj, [(pl["lon"], pl["lat"], pl["mw"]) for pl in plants], owner)
    pwr_clean = _hex_kernel_counts(
        grid, proj, [(pl["lon"], pl["lat"], pl["mw"]) for pl in plants if pl["type"] in clean_types], owner
    )

    def _make_arr():
        return [None] * n_cells

    v_pop_dens = _make_arr()
    v_pop_grow = _make_arr()
    v_aging = _make_arr()
    v_gdp_dens = _make_arr()
    v_gdp_pc = _make_arr()
    v_nl = _make_arr()
    v_income = _make_arr()
    v_rd = _make_arr()
    v_higher_ed = _make_arr()
    v_heritage = _make_arr()
    v_elev = _make_arr()
    v_forest = _make_arr()
    v_crop = _make_arr()
    v_temp_ann = _make_arr()
    v_temp_rng = _make_arr()
    v_power = _make_arr()
    v_clean_pct = _make_arr()
    v_sec_sh = _make_arr()

    for idx in range(n_cells):
        pi = owner[idx]
        if pi < 0:
            continue
        p = provs[pi]
        ci = county_arr[idx]
        co = counties_data[ci] if 0 <= ci < len(counties_data) else None
        ct = city_by_ad.get(co["city_adcode"]) if co else None

        wp20 = hr["wp20"][idx] or 0.0
        wp15 = hr["wp15"][idx] or 0.0
        v_pop_dens[idx] = round((wp20 * prov_pop_scale[pi]) / hex_area, 1)
        if wp15 >= 500.0:
            v_pop_grow[idx] = round(max(-45.0, min(80.0, 100.0 * (wp20 - wp15) / wp15)), 2)

        age65 = p["census"].get("age_65_plus")
        if age65 is not None:
            v_aging[idx] = round(age65 * 100.0, 2)

        if co and county_hex_wts.get(ci, 0.0) > 0:
            share = cell_raw_wt[idx] / county_hex_wts[ci]
            gdp_cell_100m = co["gdp_100m"] * share
            v_gdp_dens[idx] = round((gdp_cell_100m * 10000.0) / hex_area, 1)  # 万元/km²
            v_gdp_pc[idx] = round(co["gdp_per_capita"] / 10000.0, 2)  # 万元
            v_sec_sh[idx] = co["secondary_share"]
        else:
            v_gdp_pc[idx] = round((p["gdp_per_capita"] or 60000) / 10000.0, 2)
            v_sec_sh[idx] = round(100.0 * p["p2_100m"] / max(1.0, p["gdp_100m"]), 1)

        if hr["nl"][idx] is not None:
            v_nl[idx] = round(hr["nl"][idx], 1)

        v_income[idx] = ct["income_est"] if ct else p["income"]
        v_rd[idx] = round(p["rd_intensity"] * 100.0, 2)
        v_higher_ed[idx] = uni_kernel[idx]
        v_heritage[idx] = her_kernel[idx]
        v_elev[idx] = world["elev"][idx]
        v_forest[idx] = round(
            min(100.0, world["pct"]["forest"][idx] + 0.65 * world["pct"]["grass"][idx] + 0.5 * world["pct"]["pasture"][idx]),
            1,
        )
        v_crop[idx] = world["pct"]["crop"][idx]

        ja = hr["jan_c"][idx]
        ju = hr["jul_c"][idx]
        if ja is not None and ju is not None:
            v_temp_ann[idx] = round((ja + ju) / 2.0, 1)
            v_temp_rng[idx] = round(ju - ja, 1)

        if pwr_total[idx] > 0:
            v_power[idx] = round(pwr_total[idx], 1)
            v_clean_pct[idx] = round(min(100.0, 100.0 * pwr_clean[idx] / pwr_total[idx]), 1)
        else:
            v_power[idx] = 0.0

    def _spec(
        lid: str,
        group: str,
        name: str,
        en: str,
        unit: str,
        fmt: str,
        palette: list[str],
        values: list,
        desc: str,
        source_id: str,
        *,
        domain_override: list[float] | None = None,
        log_scale: bool = False,
        estimated: bool = False,
        diverging: bool = False,
    ) -> dict:
        valid = sorted(float(v) for v in values if v is not None and math.isfinite(v))
        if domain_override:
            dmin, dmax = domain_override
        elif valid:
            dmin = round(_quantile(valid, 0.02), 2)
            dmax = round(_quantile(valid, 0.98), 2)
            if dmax <= dmin:
                dmax = dmin + 1.0
        else:
            dmin, dmax = 0.0, 1.0
        return {
            "id": lid,
            "group": group,
            "name": name,
            "en": en,
            "unit": unit,
            "format": fmt,
            "palette": palette,
            "domain": [dmin, dmax],
            "min": round(valid[0], 2) if valid else 0.0,
            "max": round(valid[-1], 2) if valid else 1.0,
            "median": round(_quantile(valid, 0.5), 2) if valid else 0.0,
            "log": log_scale,
            "estimated": estimated,
            "diverging": diverging,
            "source": source_id,
            "description": desc,
            "values": values,
        }

    # Qinglv & classical cartographic ramps
    R_QINGLV = ["#efe8d4", "#a9c7a4", "#559b89", "#286c6d", "#d89242", "#9e3429"]
    R_GROW = ["#94483a", "#d69b6c", "#ede6d5", "#7bb49e", "#22655a"]
    R_NIGHT = ["#1b262f", "#244958", "#3a7d7e", "#9dbb6c", "#edc555", "#fff1ab"]
    R_GREEN = ["#ebe4d1", "#bac27b", "#6ba266", "#2c7155", "#174635"]
    R_OCHRE = ["#ece5d3", "#cfc783", "#b2bb58", "#6d9f48", "#376e35"]
    R_ELEV = ["#729a57", "#b5b468", "#cea86b", "#9b6f4b", "#8a7a6e", "#eef4f6"]
    R_TEMP = ["#2d5c7c", "#5f97a3", "#a8c59a", "#dfc065", "#b75734"]
    R_RANGE = ["#3f868b", "#85b58c", "#dec36d", "#c67d3b", "#8b3929"]
    R_INDIGO = ["#eae4d5", "#9dbbb0", "#4b8e90", "#225a70", "#143148"]
    R_CLEAN = ["#9d5438", "#d4a862", "#8cb587", "#3a8f7e", "#1c635c"]
    R_CINN = ["#efe8d6", "#cbbd78", "#79a667", "#337a6f", "#b13b2c"]

    lenses = [
        _spec("pop_density", "demo", "人口密度", "Population Density", "人/km²", "int", R_QINGLV, v_pop_dens,
              "基于 WorldPop 1 km 联合国校准栅格并按 2024 年各省统计公报守恒修正后的每平方公里常住人口密度（对数色阶）。", "worldpop", log_scale=True),
        _spec("pop_growth", "demo", "人口五年增速", "5-Year Pop Growth", "%", "signed1", R_GROW, v_pop_grow,
              "2015→2020 年 WorldPop 1 km 空间人口变化百分比（仅统计基准人口 ≥ 500 人的格网）。", "worldpop", domain_override=[-18.0, 28.0], diverging=True),
        _spec("aging", "demo", "老龄化率 (65+)", "Elderly Share (65+)", "%", "pct1", R_INDIGO, v_aging,
              "国家统计局《第七次全国人口普查》各省 65 岁及以上人口占比。", "census_7th"),

        _spec("gdp_density", "econ", "经济产值密度", "GDP Density", "万元/km²", "int", R_QINGLV, v_gdp_dens,
              "基于 2024 省/市公报与夜间灯光-人口模型守恒分解至区县及 25 km 六边形的单位面积 GDP 产出（≈ 估算模型）。", "china_official_stats", log_scale=True, estimated=True),
        _spec("gdp_per_capita", "econ", "人均 GDP", "GDP per Capita", "万元", "dec2", R_QINGLV, v_gdp_pc,
              "所属区县守恒 GDP 与常住人口比值（万元人民币/人，区县口径标 ≈）。", "china_official_stats", estimated=True),
        _spec("nightlights", "econ", "夜间灯光活力", "VIIRS Nightlights", "DN", "dec1", R_NIGHT, v_nl,
              "NASA VIIRS Black Marble 夜间灯光辐射强度均值，直观揭示都市圈、工业带与交通走廊集聚格局。", "viirs_nightlights", log_scale=True),
        _spec("income", "econ", "居民可支配收入", "Disposable Income", "元", "int", R_QINGLV, v_income,
              "各省居民人均可支配收入核定值结合城市发展系数的居民收入水平估计（元/年）。", "china_official_stats", estimated=True),

        _spec("rd_intensity", "sci", "研发投入强度", "R&D Intensity", "%", "pct2", R_INDIGO, v_rd,
              "省级 R&D 经费支出占地区生产总值比重（《中国统计年鉴 2025》）。", "china_official_stats"),
        _spec("higher_ed", "sci", "高等院校分布", "Higher Education Index", "指数", "dec1", R_INDIGO, v_higher_ed,
              "基于全国 8,000+ 高校及分校区空间落位（BD-09 → WGS-84 纠偏）的格网加权密度指数。", "china_universities", log_scale=True),
        _spec("heritage", "sci", "人文遗产与 5A 密度", "Heritage & 5A Index", "指数", "dec1", R_CINN, v_heritage,
              "融合联合国 UNESCO 世界遗产（3倍权重）与全国 370+ 处国家 5A 级旅游景区的空间文化指数。", "unesco_whc", log_scale=True),

        _spec("elevation", "land", "海拔高度", "Elevation", "m", "int", R_ELEV, v_elev,
              "NOAA ETOPO1 地形高程六边形均值，勾勒中国地形“三大阶梯”的壮阔地势。", "etopo"),
        _spec("forest_cover", "land", "林草覆盖度", "Forest & Grass Cover", "%", "pct1", R_GREEN, v_forest,
              "NASA MODIS IGBP 土地覆被分类中的林地与草地综合覆盖百分比。", "modis_landcover"),
        _spec("cropland", "land", "耕地沃野占比", "Cropland Share", "%", "pct1", R_OCHRE, v_crop,
              "NASA MODIS 耕地与农林镶嵌象元占比，展现东北、华北、长江中下游与四川盆地粮仓腹地。", "modis_landcover"),

        _spec("temp_annual", "clim", "年均气温", "Annual Mean Temp", "°C", "dec1", R_TEMP, v_temp_ann,
              "NASA MERRA-2 地表 2 米 1 月与 7 月再分析月均温平均值（开尔文色表反演）。", "gibs_climate"),
        _spec("temp_range", "clim", "冬夏温差", "Seasonal Temp Range", "°C", "dec1", R_RANGE, v_temp_rng,
              "NASA MERRA-2 7 月盛夏与 1 月隆冬均温差值，体现大陆性与海洋性气候梯度。", "gibs_climate"),

        _spec("power_mw", "infra", "电力装机分布", "Power Capacity", "MW", "int", R_QINGLV, v_power,
              "WRI 全球电厂库中国子集 4,000+ 座电厂（水/核/火/风/光）格网及一环邻域装机聚合容量。", "wri_power", log_scale=True),
        _spec("clean_power_pct", "infra", "清洁能源占比", "Clean Power Share", "%", "pct1", R_CLEAN, v_clean_pct,
              "水电、核电、风电、光伏与生物质装机在所在地电力结构中的占比（无电厂格置空）。", "wri_power", domain_override=[0.0, 100.0]),
        _spec("secondary_share", "infra", "工业制造比重", "Secondary Industry Share", "%", "pct1", R_CINN, v_sec_sh,
              "各区县第二产业增加值占 GDP 比重估计，刻画中国制造业重镇分布（≈ 模型分解）。", "china_official_stats", estimated=True),
    ]

    payload = {
        "version": 1,
        "count": len(lenses),
        "groups": GROUPS,
        "lenses": lenses,
    }
    write_web("lenses.json", payload)
    print(f"    built {len(lenses)} lenses across {len(GROUPS)} Chinese groups")
