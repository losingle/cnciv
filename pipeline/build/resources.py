"""Resources builder: WRI power plants + 18 curated Chinese strategic mineral & oil/gas bases."""

from __future__ import annotations

from collections import Counter

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web

REQUIRES = ["_world", "wri_power", "china_official_stats"]
PRODUCES = ["resources.json"]

RESOURCE_TYPES = {
    "coal_mine": {"label": "煤炭基地", "emoji": "🪨", "category": "能源矿产", "color": "#54524e"},
    "oil": {"label": "油气田", "emoji": "🛢️", "category": "能源矿产", "color": "#6b5038"},
    "gas": {"label": "天然气/页岩气", "emoji": "🔥", "category": "能源矿产", "color": "#c77d3b"},
    "rare_earths": {"label": "稀土矿", "emoji": "🧲", "category": "战略金属", "color": "#b04838"},
    "lithium": {"label": "盐湖钾锂", "emoji": "🔋", "category": "新能源金属", "color": "#458d91"},
    "iron": {"label": "大型铁矿", "emoji": "⛏️", "category": "大宗金属", "color": "#7b6c61"},
    "copper": {"label": "大型铜矿", "emoji": "🟠", "category": "大宗金属", "color": "#c17142"},
    "gold": {"label": "黄金成矿带", "emoji": "🪙", "category": "贵金属", "color": "#d4a644"},
    "hydro": {"label": "大型水电站", "emoji": "💧", "category": "清洁电源", "color": "#3d8790"},
    "nuclear": {"label": "核电站", "emoji": "⚛️", "category": "清洁电源", "color": "#55947a"},
    "wind": {"label": "风电基地", "emoji": "🌬️", "category": "清洁电源", "color": "#6aa89b"},
    "solar": {"label": "光伏基地", "emoji": "☀️", "category": "清洁电源", "color": "#deae47"},
    "coal_plant": {"label": "煤电主力机组", "emoji": "🏭", "category": "支撑电源", "color": "#80664e"},
    "gas_plant": {"label": "燃气调峰电厂", "emoji": "⚡", "category": "支撑电源", "color": "#a87948"},
}


def _snap_cell(grid: HexGrid, proj: MapProjection, owner: list[int], lon: float, lat: float) -> int:
    x, y = proj(lon, lat)
    c = grid.cell_at(x, y)
    if 0 <= c < grid.size and owner[c] >= 0:
        return c
    if c >= 0:
        for _, cand in grid.ring_search(c, max_rings=5):
            if owner[cand] >= 0:
                return cand
    return max(0, c)


def build() -> None:
    world = load_interim("_world")
    plants = load_interim("wri_power")["plants"]
    official = load_interim("china_official_stats")
    strategic = official["wonders_projects_resources"]["strategic_resources"]

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    owner = world["owner"]
    provs = world["provinces"]

    items = []
    # Strategic curated mineral & oil/gas deposits
    for idx, r in enumerate(strategic):
        cell = _snap_cell(grid, proj, owner, r["lon"], r["lat"])
        pi = owner[cell] if 0 <= cell < grid.size else -1
        items.append({
            "id": r.get("id") or f"strat-{idx}",
            "name": r["name"],
            "type": r["type"],
            "kind": "mineral",
            "lon": r["lon"],
            "lat": r["lat"],
            "cell": cell,
            "province": provs[pi]["short"] if pi >= 0 else "",
            "value": r["value"],
            "unit": r["unit"],
            "detail": r["detail"],
        })

    # Major WRI power plants (keep all nuclear/geothermal + hydro >= 150 MW + wind/solar >= 180 MW + thermal >= 800 MW;
    # avoid clutter while tracking full totals per cell/fuel!)
    fuel_counts = Counter()
    fuel_mw = Counter()
    cell_dominant: dict[int, tuple[str, float]] = {}

    for p in plants:
        fuel_counts[p["type"]] += 1
        fuel_mw[p["type"]] += p["mw"]
        cell = _snap_cell(grid, proj, owner, p["lon"], p["lat"])
        cur = cell_dominant.get(cell)
        if not cur or p["mw"] > cur[1]:
            cell_dominant[cell] = (p["type"], p["mw"])

    # Keep notable individual power markers per hex (deduplicate tight overlap by keeping highest MW per type+cell)
    best_by_cell_type: dict[tuple[int, str], dict] = {}
    for p in plants:
        t = p["type"]
        mw = p["mw"]
        keep = (
            t == "nuclear"
            or (t == "hydro" and mw >= 150)
            or (t in {"wind", "solar"} and mw >= 180)
            or (t in {"coal_plant", "gas_plant"} and mw >= 800)
        )
        if not keep:
            continue
        cell = _snap_cell(grid, proj, owner, p["lon"], p["lat"])
        key = (cell, t)
        prev = best_by_cell_type.get(key)
        if not prev or mw > prev["value"]:
            pi = owner[cell] if 0 <= cell < grid.size else -1
            best_by_cell_type[key] = {
                "id": f"pwr-{cell}-{t}",
                "name": p["name"],
                "type": t,
                "kind": "power",
                "lon": p["lon"],
                "lat": p["lat"],
                "cell": cell,
                "province": provs[pi]["short"] if pi >= 0 else "",
                "value": round(mw, 1),
                "unit": "MW",
                "detail": f"{RESOURCE_TYPES.get(t, {}).get('label', t)} · 装机 {mw:,.0f} MW",
            }

    items.extend(best_by_cell_type.values())
    type_counts = Counter(it["type"] for it in items)

    payload = {
        "version": 1,
        "count": len(items),
        "types": RESOURCE_TYPES,
        "items": items,
        "summary": {
            "total_plants": sum(fuel_counts.values()),
            "total_mw": round(sum(fuel_mw.values()), 1),
            "by_fuel_mw": {k: round(v, 1) for k, v in fuel_mw.most_common()},
            "by_fuel_count": dict(fuel_counts),
            "map_markers_by_type": dict(type_counts),
        },
    }
    write_web("resources.json", payload)
    print(f"    built {len(items)} resource markers from {sum(fuel_counts.values())} WRI plants + {len(strategic)} strategic bases")
