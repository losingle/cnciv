"""Lenses builder: 26 quantitative hex-grid lenses across 7 Chinese groups (zero emojis, polarity-tagged)."""

from __future__ import annotations

import json
import math

from ..core.hexgrid import HexGrid
from ..core.paths import WEB_DATA
from ..core.store import load_interim, write_web

REQUIRES = [
    "_world",
    "_hex_rasters",
    "_provinces",
    "_cities",
    "_counties",
    "infrastructure.json",
    "wri_power",
    "china_5a",
    "china_universities",
    "unesco_whc",
    "china_official_stats",
]
PRODUCES = ["lenses.json"]

GROUPS = [
    {"id": "demo", "label": "民生人口", "icon": "demo"},
    {"id": "econ", "label": "经济产值", "icon": "econ"},
    {"id": "sci", "label": "科教文卫", "icon": "sci"},
    {"id": "land", "label": "疆域山川", "icon": "land"},
    {"id": "clim", "label": "气候物候", "icon": "clim"},
    {"id": "infra", "label": "能源交通", "icon": "infra"},
    {"id": "society", "label": "社会文明", "icon": "society"},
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


def _sample_polyline_pts(lines: list[list[float]], step_km: float = 18.0) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    for arr in lines:
        for i in range(0, len(arr) - 2, 2):
            x0, y0, x1, y1 = arr[i], arr[i + 1], arr[i + 2], arr[i + 3]
            dist = math.hypot(x1 - x0, y1 - y0)
            segs = max(1, int(math.ceil(dist / step_km)))
            for s in range(segs + 1):
                t = s / segs
                pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
    return pts


def _min_dist_km(x: float, y: float, pts: list[tuple[float, float]]) -> float:
    if not pts:
        return 999.0
    best_sq = 1e12
    for px, py in pts:
        dx = x - px
        dy = y - py
        d2 = dx * dx + dy * dy
        if d2 < best_sq:
            best_sq = d2
    return math.sqrt(best_sq)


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

    inf_path = WEB_DATA / "infrastructure.json"
    inf = json.loads(inf_path.read_text(encoding="utf-8")) if inf_path.exists() else {}
    hsr_pts = _sample_polyline_pts([l["pts"] for l in inf.get("hsr_lines", [])], step_km=16.0)
    rail_pts = _sample_polyline_pts(inf.get("rail", []), step_km=28.0)
    ap_pts = [(float(a["x"]), float(a["y"])) for a in inf.get("airports", []) if a.get("x") is not None]
    pt_pts = [(float(p["x"]), float(p["y"])) for p in inf.get("ports", []) if p.get("x") is not None]

    from ..core.geo import MapProjection

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    n_cells = grid.size
    hex_area = grid.cell_area_km2
    owner = world["owner"]
    county_arr = world["county"]
    provs = provs_data["provinces"]
    city_by_ad = {c["adcode"]: c for c in cities_data["cities"]}

    prov_pop_scale = []
    for p in provs:
        wp = max(1.0, p["pop_2020_worldpop"])
        prov_pop_scale.append((p["pop_10k"] * 10000.0) / wp)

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
    v_youth = _make_arr()
    v_sex_ratio = _make_arr()
    v_gdp_dens = _make_arr()
    v_gdp_pc = _make_arr()
    v_nl = _make_arr()
    v_income = _make_arr()
    v_ter_sh = _make_arr()
    v_rd = _make_arr()
    v_higher_ed = _make_arr()
    v_college = _make_arr()
    v_schooling = _make_arr()
    v_heritage = _make_arr()
    v_elev = _make_arr()
    v_forest = _make_arr()
    v_crop = _make_arr()
    v_temp_ann = _make_arr()
    v_temp_rng = _make_arr()
    v_power = _make_arr()
    v_clean_pct = _make_arr()
    v_sec_sh = _make_arr()
    v_transport = _make_arr()
    v_urban = _make_arr()
    v_civ = _make_arr()

    for idx in range(n_cells):
        pi = owner[idx]
        if pi < 0:
            continue
        p = provs[pi]
        cen = p.get("census") or {}
        ci = county_arr[idx]
        co = counties_data[ci] if 0 <= ci < len(counties_data) else None
        ct = city_by_ad.get(co["city_adcode"]) if co else None

        wp20 = hr["wp20"][idx] or 0.0
        wp15 = hr["wp15"][idx] or 0.0
        v_pop_dens[idx] = round((wp20 * prov_pop_scale[pi]) / hex_area, 1)
        if wp15 >= 500.0:
            v_pop_grow[idx] = round(max(-45.0, min(80.0, 100.0 * (wp20 - wp15) / wp15)), 2)

        age65 = cen.get("age_65_plus")
        if age65 is not None:
            v_aging[idx] = round(age65 * 100.0, 2)
        age014 = cen.get("age_0_14")
        if age014 is not None:
            v_youth[idx] = round(age014 * 100.0, 2)
        sr = cen.get("sex_ratio")
        if sr is not None:
            v_sex_ratio[idx] = round(float(sr), 2)

        if co and county_hex_wts.get(ci, 0.0) > 0:
            share = cell_raw_wt[idx] / county_hex_wts[ci]
            gdp_cell_100m = co["gdp_100m"] * share
            v_gdp_dens[idx] = round((gdp_cell_100m * 10000.0) / hex_area, 1)
            v_gdp_pc[idx] = round(co["gdp_per_capita"] / 10000.0, 2)
            v_sec_sh[idx] = co["secondary_share"]
            v_ter_sh[idx] = co["tertiary_share"]
            v_college[idx] = round(co["college_pct"] * 100.0, 1)
            v_schooling[idx] = co["schooling_yrs"]
            v_civ[idx] = co["civ_score"]
        else:
            v_gdp_pc[idx] = round((p["gdp_per_capita"] or 60000) / 10000.0, 2)
            v_sec_sh[idx] = round(100.0 * p["p2_100m"] / max(1.0, p["gdp_100m"]), 1)
            v_ter_sh[idx] = round(100.0 * p["p3_100m"] / max(1.0, p["gdp_100m"]), 1)
            v_college[idx] = round(((cen.get("college_per_100k") or 16000) / 1000.0), 1)
            v_schooling[idx] = round(cen.get("avg_schooling_years") or 9.9, 2)
            v_civ[idx] = 52.0

        nl_val = hr["nl"][idx]
        if nl_val is not None:
            v_nl[idx] = round(nl_val, 1)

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
        v_urban[idx] = round(world["pct"]["developed"][idx], 1)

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

        wx, wy = grid.center_idx(idx)
        d_hsr = _min_dist_km(wx, wy, hsr_pts)
        d_rail = _min_dist_km(wx, wy, rail_pts)
        d_ap = _min_dist_km(wx, wy, ap_pts)
        d_pt = _min_dist_km(wx, wy, pt_pts)
        v_transport[idx] = round(
            min(
                100.0,
                40.0 * math.exp(-d_hsr / 85.0)
                + 22.0 * math.exp(-d_rail / 55.0)
                + 20.0 * math.exp(-d_ap / 115.0)
                + 10.0 * math.exp(-d_pt / 150.0)
                + min(8.0, (nl_val or 0.0) * 0.18),
            ),
            1,
        )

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
        polarity: str = "neutral",
        polarity_label: str = "",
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
            "polarity": polarity,
            "polarity_label": polarity_label,
            "source": source_id,
            "description": desc,
            "values": values,
        }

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
    R_IMPERIAL = ["#16272e", "#25575c", "#48988d", "#c5b665", "#e8c25a", "#d45a3d"]
    R_DUSK = ["#1b242c", "#2d3b4e", "#63465c", "#a34e57", "#de7b5e", "#f7c782"]
    R_SEX = ["#2b5f82", "#759fb8", "#e8e3d6", "#ce9156", "#8c4a2b"]

    lenses = [
        _spec("pop_density", "demo", "人口密度", "Population Density", "人/km²", "int", R_QINGLV, v_pop_dens,
              "基于 WorldPop 1 km 联合国校准栅格并按 2024 年各省统计公报守恒修正后的每平方公里常住人口密度（对数色阶）。", "worldpop",
              log_scale=True, polarity="neutral", polarity_label="空间集聚强度 · 勾勒胡焕庸人口线"),
        _spec("pop_growth", "demo", "人口五年增速", "5-Year Pop Growth", "%", "signed1", R_GROW, v_pop_grow,
              "2015→2020 年 WorldPop 1 km 空间人口变化百分比（仅统计基准人口 ≥ 500 人的格网）。", "worldpop",
              domain_override=[-18.0, 28.0], diverging=True, polarity="higher_better", polarity_label="正值青翠代表净流入增长 · 负值代表人口收缩"),
        _spec("aging", "demo", "老龄化率 (65+)", "Elderly Share (65+)", "%", "pct1", R_DUSK, v_aging,
              "国家统计局《第七次全国人口普查》各省 65 岁及以上人口占比。", "census_7th",
              polarity="higher_worse", polarity_label="数值越高老龄抚养比与养老压力越突出"),
        _spec("youth_share", "demo", "少儿人口占比 (0–14岁)", "Youth Share (0–14)", "%", "pct1", R_GREEN, v_youth,
              "《第七次全国人口普查》0–14 岁少儿人口占总人口比重，反映区域人口代际活力与长期劳动力后备。", "census_7th",
              polarity="higher_better", polarity_label="少儿比重越高 · 未来人力储备与成长动能越足"),
        _spec("sex_ratio", "demo", "常住人口性别比", "Population Sex Ratio", "女=100", "dec1", R_SEX, v_sex_ratio,
              "《第七次全国人口普查》常住人口性别比（以女性为 100 计），体现迁徙与出生结构差异。", "census_7th",
              domain_override=[95.0, 113.0], diverging=True, polarity="neutral", polarity_label="以女=100为衡 · 青色偏女高/赭色偏男高"),

        _spec("gdp_density", "econ", "经济产值密度", "GDP Density", "万元/km²", "int", R_QINGLV, v_gdp_dens,
              "基于 2024 省/市公报与夜间灯光-人口模型守恒分解至区县及 25 km 六边形的单位面积 GDP 产出（≈ 估算模型）。", "china_official_stats",
              log_scale=True, estimated=True, polarity="higher_better", polarity_label="单位国土 GDP 产出越高 · 都市经济带越集约"),
        _spec("gdp_per_capita", "econ", "人均 GDP", "GDP per Capita", "万元", "dec2", R_QINGLV, v_gdp_pc,
              "所属区县守恒 GDP 与常住人口比值（万元人民币/人，区县口径标 ≈）。", "china_official_stats",
              estimated=True, polarity="higher_better", polarity_label="人均产值越高 · 经济富裕度与劳动生产率越强"),
        _spec("nightlights", "econ", "夜间灯光活力", "VIIRS Nightlights", "DN", "dec1", R_NIGHT, v_nl,
              "NASA VIIRS Black Marble 夜间灯光辐射强度均值，直观揭示都市圈、工业带与交通走廊集聚格局。", "viirs_nightlights",
              log_scale=True, polarity="higher_better", polarity_label="夜间光照越炽盛 · 城镇商业与能源活跃度越高"),
        _spec("income", "econ", "居民可支配收入", "Disposable Income", "元", "int", R_QINGLV, v_income,
              "各省居民人均可支配收入核定值结合城市发展系数的居民收入水平估计（元/年）。", "china_official_stats",
              estimated=True, polarity="higher_better", polarity_label="居民实际可支配购买力越充裕"),
        _spec("tertiary_share", "econ", "现代服务业占比 (三产)", "Tertiary Industry Share", "%", "pct1", R_INDIGO, v_ter_sh,
              "各区县第三产业增加值占 GDP 比重（≈ 在省市核定总额下由 RAS 平衡模型分解）。", "china_official_stats",
              estimated=True, polarity="higher_better", polarity_label="金融·科创·文旅·数字服务等三产比重"),

        _spec("rd_intensity", "sci", "研发投入强度", "R&D Intensity", "%", "pct2", R_INDIGO, v_rd,
              "省级 R&D 经费支出占地区生产总值比重（《中国统计年鉴 2025》）。", "china_official_stats",
              polarity="higher_better", polarity_label="R&D 占比越高 · 原创科研投入强度越大"),
        _spec("higher_ed", "sci", "高等院校分布", "Higher Education Index", "指数", "dec1", R_INDIGO, v_higher_ed,
              "基于全国 8,000+ 高校及分校区空间落位（BD-09 → WGS-84 纠偏）的格网加权密度指数。", "china_universities",
              log_scale=True, polarity="higher_better", polarity_label="高校与分校区空间密集度越突出"),
        _spec("college_rate", "sci", "大专及以上学历占比", "College Attainment", "%", "pct1", R_IMPERIAL, v_college,
              "融合七普分省受教育结构、区县高校点位与灯光系数估算的大专以上高学历人口比重（≈）。", "census_7th",
              estimated=True, polarity="higher_better", polarity_label="高素质人才集聚度随数值显著上升"),
        _spec("schooling_yrs", "sci", "平均受教育年限", "Mean Schooling Years", "年", "dec1", R_CLEAN, v_schooling,
              "以七普 15 岁及以上人口平均受教育年限为基础的区县教育积淀分布（≈）。", "census_7th",
              estimated=True, polarity="higher_better", polarity_label="人均受教育年限越长 · 基础教化底蕴越深"),
        _spec("heritage", "sci", "人文遗产与 5A 密度", "Heritage & 5A Index", "指数", "dec1", R_CINN, v_heritage,
              "融合联合国 UNESCO 世界遗产（3倍权重）与全国 370+ 处国家 5A 级旅游景区的空间文化指数。", "unesco_whc",
              log_scale=True, polarity="higher_better", polarity_label="世界遗产与 5A 级历史文化名胜富集度"),

        _spec("elevation", "land", "海拔高度", "Elevation", "m", "int", R_ELEV, v_elev,
              "NOAA ETOPO1 地形高程六边形均值，勾勒中国地形“三大阶梯”的壮阔地势。", "etopo",
              polarity="neutral", polarity_label="阶梯海拔高程 · 刻画青藏雪岭至滨海平原"),
        _spec("forest_cover", "land", "林草覆盖度", "Forest & Grass Cover", "%", "pct1", R_GREEN, v_forest,
              "NASA MODIS IGBP 土地覆被分类中的林地与草地综合覆盖百分比。", "modis_landcover",
              polarity="higher_better", polarity_label="森林与草甸生态涵养屏障覆盖越充沛"),
        _spec("cropland", "land", "耕地沃野占比", "Cropland Share", "%", "pct1", R_OCHRE, v_crop,
              "NASA MODIS 耕地与农林镶嵌象元占比，展现东北、华北、长江中下游与四川盆地粮仓腹地。", "modis_landcover",
              polarity="higher_better", polarity_label="高比例耕地指示国家核心粮食主产沃野"),

        _spec("temp_annual", "clim", "年均气温", "Annual Mean Temp", "°C", "dec1", R_TEMP, v_temp_ann,
              "NASA MERRA-2 地表 2 米 1 月与 7 月再分析月均温平均值（开尔文色表反演）。", "gibs_climate",
              polarity="neutral", polarity_label="南北积温与热量带梯度变化"),
        _spec("temp_range", "clim", "冬夏温差", "Seasonal Temp Range", "°C", "dec1", R_RANGE, v_temp_rng,
              "NASA MERRA-2 7 月盛夏与 1 月隆冬均温差值，体现大陆性与海洋性气候梯度。", "gibs_climate",
              polarity="higher_worse", polarity_label="温差越大越趋向大陆性极端寒暑交替"),

        _spec("power_mw", "infra", "电力装机分布", "Power Capacity", "MW", "int", R_QINGLV, v_power,
              "WRI 全球电厂库中国子集 4,000+ 座电厂（水/核/火/风/光）格网及一环邻域装机聚合容量。", "wri_power",
              log_scale=True, polarity="higher_better", polarity_label="区域电源装机支撑与能源外送枢纽强弱"),
        _spec("clean_power_pct", "infra", "清洁能源占比", "Clean Power Share", "%", "pct1", R_CLEAN, v_clean_pct,
              "水电、核电、风电、光伏与生物质装机在所在地电力结构中的占比（无电厂格置空）。", "wri_power",
              domain_override=[0.0, 100.0], polarity="higher_better", polarity_label="清洁低碳电源比重越高 · 能源结构越绿色"),
        _spec("secondary_share", "infra", "工业制造比重", "Secondary Industry Share", "%", "pct1", R_CINN, v_sec_sh,
              "各区县第二产业增加值占 GDP 比重估计，刻画中国制造业重镇分布（≈ 模型分解）。", "china_official_stats",
              estimated=True, polarity="neutral", polarity_label="高工业比重点亮长三角/珠三角/能源重化走廊"),
        _spec("transport_hub", "infra", "立体交通可达性指数", "Transport Hub Index", "指数", "dec1", R_IMPERIAL, v_transport,
              "综合八纵八横高铁走廊、普速铁路网、261 座机场与 49 座海河大港的空间核距可达性评分（0–100）。", "natural_earth",
              domain_override=[5.0, 96.0], polarity="higher_better", polarity_label="综合公铁水空立体枢轴通达效率越高"),

        _spec("urban_built", "society", "地表城镇建设强度", "Urban Built-up Intensity", "%", "pct1", R_NIGHT, v_urban,
              "NASA MODIS 城市与建筑用地象元在 25 km 六边形中的面积占比（对数色阶），映射都市连绵区空间形态。", "modis_landcover",
              log_scale=True, polarity="neutral", polarity_label="地表硬化建成区集聚程度与都会带轮廓"),
        _spec("civ_index", "society", "九州综合发展指数", "Civilization Index", "分", "dec1", R_IMPERIAL, v_civ,
              "融合人均 GDP、平均受教育年限、R&D 强度、夜间灯光、立体交通与世界遗产的区县综合文明发展评分（15–100）。", "china_official_stats",
              domain_override=[20.0, 88.0], estimated=True, polarity="higher_better", polarity_label="物质财赋·人文教化·科创通达多维并重"),
    ]

    payload = {
        "version": 1,
        "count": len(lenses),
        "groups": GROUPS,
        "lenses": lenses,
    }
    write_web("lenses.json", payload)
    print(f"    built {len(lenses)} lenses across {len(GROUPS)} Chinese groups")
