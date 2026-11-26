"""World builder: 25 km Albers hex grid, 34 provinces, 2,844+ counties, ETOPO1 relief, MODIS cover, rivers & South China Sea inset."""

from __future__ import annotations

import math
from collections import Counter, defaultdict

from ..core.geo import AlbersChina, MapProjection, Shape, ShapeIndex, clip_polyline, simplify_polyline
from ..core.hexgrid import SQRT3, HexGrid, hex_lattice
from ..core.store import load_interim, save_interim, write_web

REQUIRES = ["datav_boundaries", "natural_earth", "etopo", "modis_landcover", "china_official_stats"]
PRODUCES = ["_world", "world.json"]

HEX_RADIUS_KM = 25.0
MARGIN_KM = 180.0
WATER, FOREIGN = -1, -2
LAND, OCEAN, COAST, LAKE = range(4)
FLAT, HILLS, MOUNTAINS, PEAKS = range(4)

WATER_TABLE = [
    {"id": LAND, "name": "陆地", "rule": "7 个采样点（中心+6顶点）至少 4 点落于中国省级或邻国陆地轮廓内，并结合 ETOPO1 海深/湖泊修正。"},
    {"id": OCEAN, "name": "深海", "color": "#15384a", "rule": "水深超过 200 米且不邻接陆地六边形的远海海域。"},
    {"id": COAST, "name": "浅海", "color": "#276273", "rule": "邻接陆地或 ETOPO1 平均水深浅于 200 米的近岸大陆架。"},
    {"id": LAKE, "name": "湖泊", "color": "#36818d", "rule": "Natural Earth 1:50m 大型湖泊（青海湖、鄱阳湖、洞庭湖、太湖、呼伦湖、纳木错等）。"},
]

RELIEF_TABLE = [
    {"id": FLAT, "name": "平原", "rule": "格内地形起伏标准差 < 85 m（含谷底平原自动降档修正）。"},
    {"id": HILLS, "name": "丘陵", "rule": "格内 ETOPO1 高程标准差 ≥ 85 m。"},
    {"id": MOUNTAINS, "name": "山地", "rule": "格内高程标准差 ≥ 260 m，或平均海拔 ≥ 2,300 m。"},
    {"id": PEAKS, "name": "雪峰", "rule": "最高采样海拔 ≥ 4,500 m 或平均海拔 ≥ 3,800 m（青藏/天山/昆仑/横断冰峰）。"},
]

COVER = [
    (1, "forest_deciduous", "落叶阔叶林", "#4e8355", "MODIS 落叶阔叶/落叶针叶林占主导（东北、华北山地）。"),
    (2, "forest_evergreen", "常绿林", "#295d4c", "MODIS 常绿阔叶/常绿针叶林占主导（江南、华南、西南林区）。"),
    (3, "forest_mixed", "针阔混交林", "#3a7352", "MODIS 混交林占主导（大小兴安岭、长白山、秦岭）。"),
    (4, "scrub", "灌丛荒漠", "#b6a16e", "MODIS 灌丛占主导（黄土高原干谷、内蒙古西部、新疆荒漠边缘）。"),
    (5, "grassland", "草原", "#8ba65a", "MODIS 草原占主导（呼伦贝尔、锡林郭勒、藏北羌塘草原）。"),
    (6, "pasture", "疏林草地", "#6f9256", "MODIS 疏林萨瓦纳/林草过渡带。"),
    (7, "cropland", "耕地沃野", "#bcb056", "MODIS 耕地及农林镶嵌占主导（东北平原、华北平原、长江中下游、四川盆地）。"),
    (8, "wetland", "湿地水乡", "#438474", "MODIS 永久湿地占主导（三江平原、辽河口、长江口、若尔盖湿地）。"),
    (9, "urban", "城镇聚落", "#7f7b72", "MODIS 城镇建成区占比 ≥ 18%（京津冀、长三角、珠三角城市群核心）。"),
    (10, "barren", "戈壁裸岩", "#bfa980", "MODIS 裸地占主导（塔克拉玛干、巴丹吉林、柴达木、昆仑高寒荒漠）。"),
    (11, "ice", "冰川积雪", "#e6edf0", "MODIS 永久冰雪占主导（喜马拉雅、念青唐古拉、喀喇昆仑冰川带）。"),
]

COVER_CHAR_GROUP = {
    "d": "forest_d", "e": "forest_e", "x": "forest_x",
    "s": "shrub", "g": "grass", "p": "pasture",
    "c": "crop", "v": "wetland", "u": "developed",
    "b": "barren", "i": "ice",
}

RIVER_ZH = {
    "Yangtze": "长江", "Chang Jiang": "长江",
    "Yellow": "黄河", "Huang He": "黄河",
    "Xi": "珠江（西江）", "Pearl": "珠江", "Zhujiang": "珠江",
    "Amur": "黑龙江", "Heilongjiang": "黑龙江",
    "Songhua": "松花江", "Sungari": "松花江",
    "Nen": "嫩江",
    "Yarlung": "雅鲁藏布江", "Brahmaputra": "雅鲁藏布江",
    "Mekong": "澜沧江", "Lancang": "澜沧江",
    "Salween": "怒江", "Nu": "怒江",
    "Tarim": "塔里木河",
    "Yalong": "雅砻江",
    "Jinsha": "金沙江",
    "Min": "岷江",
    "Jialing": "嘉陵江",
    "Han": "汉江",
    "Xiang": "湘江",
    "Gan": "赣江",
    "Huai": "淮河",
    "Liao": "辽河",
    "Hai": "海河",
    "Wei": "渭河",
    "Ussuri": "乌苏里江",
    "Argun": "额尔古纳河",
    "Irtysh": "额尔齐斯河",
    "Ili": "伊犁河",
    "Red": "元江（红河）",
}


def _river_label(name: str, name_zh: str) -> str:
    if name_zh:
        return name_zh
    for k, v in RIVER_ZH.items():
        if k.lower() in (name or "").lower():
            return v
    return name or "河流"


def _classify_relief(mean_alt: float, max_alt: float, std_alt: float) -> int:
    if max_alt >= 4500.0 or mean_alt >= 3800.0:
        return PEAKS
    if std_alt >= 260.0 or mean_alt >= 2300.0:
        return MOUNTAINS
    if std_alt >= 85.0:
        return HILLS
    return FLAT


def _is_valley_floor(samples: list[float]) -> bool:
    if len(samples) < 6:
        return False
    v = sorted(samples)
    lo = v[: max(3, int(len(v) * 0.6))]
    return lo[-1] < 450.0 and (lo[-1] - lo[0]) < 65.0


def _dominant_cover(counts: Counter, land_n: int) -> int:
    if land_n <= 0:
        return 0
    if round(100.0 * counts["developed"] / land_n) >= 18:
        return 9
    f_tot = counts["forest_d"] + counts["forest_e"] + counts["forest_x"]
    groups = {
        "forest": f_tot,
        "scrub": counts["shrub"],
        "grassland": counts["grass"],
        "pasture": counts["pasture"],
        "cropland": counts["crop"],
        "wetland": counts["wetland"],
        "barren": counts["barren"],
        "ice": counts["ice"],
    }
    best = max(groups, key=lambda k: groups[k])
    if groups[best] == 0:
        return 9 if counts["developed"] > 0 else 0
    if best == "forest":
        fd, fe, fx = counts["forest_d"], counts["forest_e"], counts["forest_x"]
        if fe >= fd and fe >= fx:
            return 2
        if fd >= fe and fd >= fx:
            return 1
        return 3
    return {"scrub": 4, "grassland": 5, "pasture": 6, "cropland": 7, "wetland": 8, "barren": 10, "ice": 11}[best]


def build() -> None:
    bounds = load_interim("datav_boundaries")
    ne = load_interim("natural_earth")
    etopo = load_interim("etopo")
    modis = load_interim("modis_landcover")
    official = load_interim("china_official_stats")

    prov_ref = {p["adcode"]: p for p in official["provinces_official"]["provinces"]}

    # Focus Albers window on China mainland + Hainan + Taiwan + coastal margin (17°N..54°N, 73°E..136°E)
    albers = AlbersChina()
    provs_raw = bounds["provinces"]
    pts_a = [albers(pt[0], pt[1]) for p in provs_raw for r in p["rings"] for pt in r if pt[1] >= 17.5]
    min_x = min(x for x, _ in pts_a)
    max_x = max(x for x, _ in pts_a)
    min_y = min(y for _, y in pts_a)
    max_y = max(y for _, y in pts_a)
    proj = MapProjection(min_x=min_x, max_y=max_y, margin=MARGIN_KM)

    width = round((max_x - min_x) + 2.0 * MARGIN_KM, 1)
    height = round((max_y - min_y) + 2.0 * MARGIN_KM, 1)
    grid = HexGrid.covering(width, height, HEX_RADIUS_KM)
    n_cells = grid.size
    print(f"    China hex grid: {grid.cols}x{grid.rows} = {n_cells} cells ({width:.0f}x{height:.0f} km)")

    # Province spatial index
    prov_shapes = [Shape([[proj(lon, lat) for lon, lat in ring] for ring in p["rings"]]) for p in provs_raw]
    prov_idx = ShapeIndex(prov_shapes, cell_km=120.0)
    prov_adcode_to_i = {p["adcode"]: i for i, p in enumerate(provs_raw)}

    # County spatial index (filter polygons inside main map or keep all for metadata)
    counties_raw = bounds["counties"]
    county_shapes = [Shape([[proj(lon, lat) for lon, lat in ring] for ring in c["rings"]]) for c in counties_raw]
    county_idx = ShapeIndex(county_shapes, cell_km=60.0)

    # Foreign & lake spatial indexes
    foreign_shapes = [Shape([[proj(lon, lat) for lon, lat in ring] for ring in c["rings"]]) for c in ne["countries"]]
    foreign_idx = ShapeIndex(foreign_shapes, cell_km=150.0)
    lake_shapes = [Shape([[proj(lon, lat) for lon, lat in ring] for ring in l["rings"]]) for l in ne["lakes"]]
    lake_idx = ShapeIndex(lake_shapes, cell_km=100.0)

    # 7-sample offsets (centre + 6 mid-vertices at 0.72 R)
    R = HEX_RADIUS_KM
    sample_offsets = [(0.0, 0.0)] + [
        (0.72 * R * math.cos(math.radians(60 * k - 30)), 0.72 * R * math.sin(math.radians(60 * k - 30)))
        for k in range(6)
    ]

    owner = [WATER] * n_cells
    county_arr = [-1] * n_cells
    county_samples: list[list[int]] = [[] for _ in range(n_cells)]
    water = [LAND] * n_cells

    for idx in range(n_cells):
        cx, cy = grid.center_idx(idx)
        p_votes = []
        c_votes = []
        f_count = 0
        for s_k, (dx, dy) in enumerate(sample_offsets):
            sx, sy = cx + dx, cy + dy
            pi = prov_idx.locate(sx, sy)
            if pi >= 0:
                p_votes.append(pi)
                ci = county_idx.locate(sx, sy)
                if ci >= 0:
                    c_votes.append(ci)
                    county_samples[idx].append(ci)
            elif foreign_idx.locate(sx, sy) >= 0:
                f_count += 1

        if len(p_votes) >= 4 or (p_votes and len(p_votes) + f_count >= 4 and len(p_votes) >= f_count):
            cnt = Counter(p_votes)
            owner[idx] = cnt.most_common(1)[0][0]
            if c_votes:
                ccnt = Counter(c_votes)
                county_arr[idx] = ccnt.most_common(1)[0][0]
        elif f_count >= 4:
            owner[idx] = FOREIGN
        else:
            # Check lake at centre
            if lake_idx.locate(cx, cy) >= 0:
                water[idx] = LAKE
            else:
                water[idx] = OCEAN

    # Ensure every province has at least its capital/centroid cell on land (e.g. Macao / small coastal islands)
    for pi, p in enumerate(provs_raw):
        if p.get("center"):
            px, py = proj(p["center"][0], p["center"][1])
            ci = grid.cell_at(px, py)
            if ci >= 0 and owner[ci] < 0:
                owner[ci] = pi
                water[ci] = LAND

    # Bin ETOPO1 samples into hexes
    etopo_bins: list[list[int]] = [[] for _ in range(n_cells)]
    for lon, lat, alt in zip(etopo["lon"], etopo["lat"], etopo["alt"]):
        x, y = proj(lon, lat)
        ci = grid.cell_at(x, y)
        if ci >= 0:
            etopo_bins[ci].append(alt)

    # Mark coastal vs deep ocean, and lakes above sea level
    for idx in range(n_cells):
        if owner[idx] >= 0 or owner[idx] == FOREIGN:
            water[idx] = LAND
            continue
        if water[idx] == LAKE:
            continue
        alts = etopo_bins[idx]
        mean_alt = sum(alts) / len(alts) if alts else -2000.0
        touches_land = any(owner[nb] != WATER for nb in grid.neighbours(idx))
        if mean_alt > 10.0 and sum(1 for nb in grid.neighbours(idx) if owner[nb] >= 0) >= 4:
            # Enclosed inland land depression / narrow basin
            nb_p = [owner[nb] for nb in grid.neighbours(idx) if owner[nb] >= 0]
            owner[idx] = Counter(nb_p).most_common(1)[0][0]
            water[idx] = LAND
        elif touches_land or mean_alt > -200.0:
            water[idx] = COAST
        else:
            water[idx] = OCEAN

    # Compute elevation & relief per cell
    elev = [0] * n_cells
    elev_max = [0] * n_cells
    relief = [FLAT] * n_cells
    for idx in range(n_cells):
        alts = etopo_bins[idx]
        if water[idx] != LAND:
            sea = [a for a in alts if a <= 0]
            elev[idx] = int(round(sum(sea) / len(sea))) if sea else (-4000 if water[idx] == OCEAN else -50)
            elev_max[idx] = 0
            relief[idx] = FLAT
            continue
        land_alts = [a for a in alts if a >= -100] or alts
        if not land_alts:
            elev[idx] = 50
            elev_max[idx] = 50
            relief[idx] = FLAT
            continue
        mean_a = sum(land_alts) / len(land_alts)
        max_a = max(land_alts)
        var = sum((a - mean_a) ** 2 for a in land_alts) / len(land_alts)
        std_a = math.sqrt(var)
        rel = _classify_relief(mean_a, max_a, std_a)
        if rel > FLAT and _is_valley_floor(land_alts):
            rel = max(FLAT, rel - 1)
        elev[idx] = int(round(mean_a))
        elev_max[idx] = int(round(max_a))
        relief[idx] = rel

    # Sample MODIS land cover inside each US/China hex using 2 km lattice
    m_rows = modis["rows"]
    m_w, m_h = modis["width"], modis["height"]
    m_lon0, m_lat0 = modis["lon0"], modis["lat0"]
    m_dlon, m_dlat = modis["dlon"], modis["dlat"]
    lattice = hex_lattice(HEX_RADIUS_KM, 2.0)

    cover = [0] * n_cells
    pct_keys = ("forest", "crop", "pasture", "grass", "shrub", "wetland", "developed", "barren")
    pct = {k: [0] * n_cells for k in pct_keys}

    for idx in range(n_cells):
        if owner[idx] < 0:
            continue
        cx, cy = grid.center_idx(idx)
        cnts: Counter = Counter()
        land_n = 0
        for dx, dy in lattice:
            lon, lat = proj.inverse(cx + dx, cy + dy)
            mc = int((lon - m_lon0) / m_dlon)
            mr = int((lat - m_lat0) / m_dlat)
            if not (0 <= mc < m_w and 0 <= mr < m_h):
                continue
            ch = m_rows[mr][mc]
            if ch in (".", "w"):
                continue
            grp = COVER_CHAR_GROUP.get(ch)
            if grp:
                cnts[grp] += 1
                land_n += 1
        if land_n == 0:
            continue
        cover[idx] = _dominant_cover(cnts, land_n)
        f_sum = cnts["forest_d"] + cnts["forest_e"] + cnts["forest_x"]
        pct["forest"][idx] = int(round(100.0 * f_sum / land_n))
        pct["crop"][idx] = int(round(100.0 * cnts["crop"] / land_n))
        pct["pasture"][idx] = int(round(100.0 * cnts["pasture"] / land_n))
        pct["grass"][idx] = int(round(100.0 * cnts["grass"] / land_n))
        pct["shrub"][idx] = int(round(100.0 * cnts["shrub"] / land_n))
        pct["wetland"][idx] = int(round(100.0 * cnts["wetland"] / land_n))
        pct["developed"][idx] = int(round(100.0 * cnts["developed"] / land_n))
        pct["barren"][idx] = int(round(100.0 * (cnts["barren"] + cnts["ice"]) / land_n))

    # Project and clip Chinese rivers
    rivers_out = []
    for rv in ne["rivers"]:
        if rv["rank"] > 9:
            continue
        pts_km = [proj(lon, lat) for lon, lat in rv["line"]]
        for piece in clip_polyline(pts_km, width, height):
            simp = simplify_polyline(piece, 4.0)
            if len(simp) >= 2:
                flat = [round(v, 1) for p in simp for v in p]
                rivers_out.append({
                    "name": _river_label(rv["name"], rv.get("name_zh", "")),
                    "en": rv["name"],
                    "rank": rv["rank"],
                    "pts": flat,
                })

    # South China Sea Inset data (lon/lat box 105..122 E, 3..23 N)
    inset_ten_dash = []
    for seg in bounds.get("ten_dash", []):
        pts_d = [[round(lon, 3), round(lat, 3)] for lon, lat in seg if 104 <= lon <= 125 and 2 <= lat <= 26]
        if len(pts_d) >= 2:
            inset_ten_dash.append(pts_d)
    hainan_polys = []
    for p in provs_raw:
        if p["adcode"] in {"460000", "440000", "450000", "710000"}:
            for rg in p["rings"]:
                sub = [[round(lon, 3), round(lat, 3)] for lon, lat in rg if 104 <= lon <= 124 and 17 <= lat <= 24]
                if len(sub) >= 3:
                    hainan_polys.append(sub[:: max(1, len(sub) // 90)])

    inset = {
        "title": "南海诸岛",
        "lon_min": 106.0,
        "lon_max": 122.0,
        "lat_min": 3.0,
        "lat_max": 23.5,
        "ten_dash": inset_ten_dash,
        "land_polys": hainan_polys,
        "islands": [
            {"name": "东沙群岛", "lon": 116.72, "lat": 20.70, "kind": "archipelago"},
            {"name": "西沙群岛", "lon": 112.34, "lat": 16.83, "kind": "archipelago"},
            {"name": "中沙群岛（黄岩岛）", "lon": 117.76, "lat": 15.15, "kind": "archipelago"},
            {"name": "南沙群岛", "lon": 114.30, "lat": 10.20, "kind": "archipelago"},
            {"name": "曾母暗沙", "lon": 112.27, "lat": 3.97, "kind": "shoal"},
        ],
    }

    provs_meta = []
    for p in provs_raw:
        ref = prov_ref.get(p["adcode"], {})
        provs_meta.append({
            "adcode": p["adcode"],
            "abbr": ref.get("abbr", p["name"][:1]),
            "name": p["name"],
            "short": ref.get("short", p["name"]),
            "en": ref.get("en", p["name"]),
        })

    counties_meta = [
        {
            "adcode": c["adcode"],
            "name": c["name"],
            "prov_adcode": c["prov_adcode"],
            "city_adcode": c["city_adcode"],
        }
        for c in counties_raw
    ]

    cover_table = [
        {"id": cid, "key": key, "name": name, "color": col, "rule": rule}
        for cid, key, name, col, rule in COVER
    ]

    world_json = {
        "version": 1,
        "grid": grid.to_dict(),
        "width": width,
        "height": height,
        "margin": MARGIN_KM,
        "projection": proj.to_dict(),
        "owner": owner,
        "county": county_arr,
        "elev": elev,
        "elev_max": elev_max,
        "water": water,
        "relief": relief,
        "cover": cover,
        "pct": pct,
        "tables": {
            "water": WATER_TABLE,
            "relief": RELIEF_TABLE,
            "cover": cover_table,
        },
        "provinces": provs_meta,
        "counties": counties_meta,
        "rivers": rivers_out,
        "inset": inset,
    }

    write_web("world.json", world_json)
    save_interim(
        "_world",
        {
            "grid": grid.to_dict(),
            "width": width,
            "height": height,
            "projection": proj.to_dict(),
            "owner": owner,
            "county": county_arr,
            "county_samples": county_samples,
            "water": water,
            "relief": relief,
            "cover": cover,
            "elev": elev,
            "elev_max": elev_max,
            "pct": pct,
            "provinces": provs_meta,
            "counties": counties_meta,
        },
        vintage="Albers China 25 km hex world",
    )
    cn_cells = sum(1 for o in owner if o >= 0)
    print(f"    China land cells: {cn_cells}, counties: {len(counties_meta)}, rivers: {len(rivers_out)}")
