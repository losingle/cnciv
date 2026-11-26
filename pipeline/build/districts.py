"""Districts builder: Civ-style functional districts placed cleanly around Chinese cities."""

from __future__ import annotations

from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web

REQUIRES = ["_world", "_cities"]
PRODUCES = ["districts.json"]

DISTRICT_TYPES = {
    "civic": {"label": "政务中枢", "en": "Civic Center", "yield": "gold", "color": "#c93f31"},
    "industrial": {"label": "工造重镇", "en": "Industrial Zone", "yield": "production", "color": "#d68438"},
    "harbor": {"label": "港航枢纽", "en": "Harbor", "yield": "gold", "color": "#347b8c"},
    "campus": {"label": "格物学府", "en": "Science Campus", "yield": "science", "color": "#4b9592"},
    "commercial": {"label": "金融商埠", "en": "Commercial Hub", "yield": "gold", "color": "#dfc053"},
    "theater": {"label": "文脉胜境", "en": "Cultural Quarter", "yield": "culture", "color": "#9b6aa8"},
    "granary": {"label": "沃野农垦", "en": "Agricultural Base", "yield": "food", "color": "#6ea055"},
}


def build() -> None:
    world = load_interim("_world")
    cities = load_interim("_cities")["cities"]

    grid = HexGrid.from_dict(world["grid"])
    owner = world["owner"]
    water = world["water"]

    def _touches_water(cell: int) -> bool:
        return any(water[nb] != 0 for nb in grid.neighbours(cell))

    used_cells: set[int] = set()
    map_districts: list[dict] = []
    by_city: dict[str, list[dict]] = {}

    for c in cities:
        center = c["cell"]
        gdp = c["gdp_100m"]
        p1_sh = c["p1_100m"] / max(0.01, gdp)
        p2_sh = c["p2_100m"] / max(0.01, gdp)
        p3_sh = c["p3_100m"] / max(0.01, gdp)

        # Determine functional profile present inside City View
        specs: list[tuple[str, str, int]] = []
        if c["is_capital"] or c["tier"] == 1:
            specs.append(("civic", f"{c['short']}政务与枢密中枢", 5))
        if p2_sh >= 0.30 or gdp >= 4000:
            specs.append(("industrial", f"{c['short']}先进制造园区", round(c["p2_100m"])))
        if c["ports_mt"] >= 40 or _touches_water(center):
            specs.append(("harbor", f"{c['short']}港航物流枢纽", round(c["ports_mt"] or 30)))
        if c["universities"] >= 6 or c["college_pct"] >= 0.24:
            specs.append(("campus", f"{c['short']}高教科学城", c["universities"] or 3))
        if p3_sh >= 0.50 or c["tier"] <= 2:
            specs.append(("commercial", f"{c['short']}金融商贸区", round(c["p3_100m"])))
        if c["unesco"] >= 1 or c["scenic_5a"] >= 2 or c["tier"] <= 2:
            specs.append(("theater", f"{c['short']}历史文化风貌区", max(1, c["unesco"] * 3 + c["scenic_5a"])))
        if p1_sh >= 0.12 or len(specs) < 3:
            specs.append(("granary", f"{c['short']}都市农副产区", max(1, round(c["p1_100m"]))))

        city_items = []
        place_on_map = c["tier"] <= 2 or c["is_capital"] or gdp >= 2400
        # Reserve city center first
        used_cells.add(center)

        candidates = [cand for ring, cand in grid.ring_search(center, max_rings=3) if ring >= 1 and owner[cand] >= 0 and cand not in used_cells]
        for kind, label, score in specs[:5]:
            chosen_cell = None
            if place_on_map and candidates:
                if kind == "harbor":
                    coastal = [cd for cd in candidates if _touches_water(cd)]
                    chosen_cell = coastal[0] if coastal else candidates[0]
                else:
                    chosen_cell = candidates[0]
                candidates.remove(chosen_cell)
                used_cells.add(chosen_cell)
                map_districts.append({
                    "id": f"dist-{c['adcode']}-{kind}",
                    "city_adcode": c["adcode"],
                    "city_idx": c["idx"],
                    "city_name": c["short"],
                    "kind": kind,
                    "label": label,
                    "cell": chosen_cell,
                    "score": score,
                })
            city_items.append({
                "kind": kind,
                "kind_label": DISTRICT_TYPES[kind]["label"],
                "label": label,
                "yield": DISTRICT_TYPES[kind]["yield"],
                "cell": chosen_cell,
                "score": score,
            })
        by_city[c["adcode"]] = city_items

    payload = {
        "version": 1,
        "types": DISTRICT_TYPES,
        "map_count": len(map_districts),
        "districts": map_districts,
        "by_city": by_city,
    }
    write_web("districts.json", payload)
    print(f"    built {len(map_districts)} map districts across {len(by_city)} cities")
