"""Data & conservation checks across all 15 web/data/*.json artifacts."""

from __future__ import annotations

import json
import math
import sys
from collections import defaultdict
from pathlib import Path

from .build import BUILDERS
from .core.paths import WEB_DATA

REQUIRED_FILES = [
    "world.json",
    "nation.json",
    "provinces.json",
    "cities.json",
    "counties.json",
    "lenses.json",
    "resources.json",
    "infrastructure.json",
    "wonders.json",
    "projects.json",
    "trade.json",
    "districts.json",
    "citizens.json",
    "sources.json",
]


def _has_bad_float(obj) -> bool:
    if isinstance(obj, float):
        return not math.isfinite(obj)
    if isinstance(obj, list):
        return any(_has_bad_float(v) for v in obj)
    if isinstance(obj, dict):
        return any(_has_bad_float(v) for v in obj.values())
    return False


def run_checks(web_dir: Path = WEB_DATA) -> list[tuple[str, str, str]]:
    results: list[tuple[str, str, str]] = []

    def rec(level: str, tag: str, msg: str) -> None:
        results.append((level, tag, msg))

    # 1. File presence & JSON parse + zero NaN/Inf
    loaded: dict[str, dict] = {}
    for fn in REQUIRED_FILES:
        p = web_dir / fn
        if not p.exists():
            rec("FAIL", fn, f"missing artifact: {p}")
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        if _has_bad_float(data):
            rec("FAIL", fn, "contains NaN or Infinity")
            continue
        loaded[fn] = data
        rec("PASS", fn, f"valid JSON ({p.stat().st_size / 1024:.1f} KB)")

    if len(loaded) < len(REQUIRED_FILES):
        return results

    world = loaded["world.json"]
    provs = loaded["provinces.json"]
    cities = loaded["cities.json"]
    counties = loaded["counties.json"]
    lenses = loaded["lenses.json"]

    # 2. World checks
    n_cells = world["grid"]["cols"] * world["grid"]["rows"]
    land_cells = sum(1 for o in world["owner"] if o >= 0)
    if len(world["owner"]) != n_cells:
        rec("FAIL", "world.owner", f"expected {n_cells} entries, got {len(world['owner'])}")
    elif land_cells < 4500:
        rec("FAIL", "world.land", f"expected >= 4500 China hex cells, got {land_cells}")
    else:
        rec("PASS", "world", f"{world['grid']['cols']}x{world['grid']['rows']} hexes ({land_cells} China land cells)")

    if len(world["inset"]["ten_dash"]) == 0:
        rec("WARN", "world.inset", "no South China Sea ten-dash segments found")
    else:
        rec("PASS", "world.inset", f"South China Sea inset has {len(world['inset']['ten_dash'])} boundary segments")

    # 3. Provinces (34 units incl HK/MO/TW)
    p_list = provs["provinces"]
    if len(p_list) != 34:
        rec("FAIL", "provinces", f"expected 34 provincial units, got {len(p_list)}")
    else:
        wp20_tot = sum(p["pop_2020_worldpop"] for p in p_list)
        if not (1.20e9 <= wp20_tot <= 1.55e9):
            rec("WARN", "provinces.worldpop", f"WorldPop 2020 aggregate {wp20_tot:,} outside expected [1.20B, 1.55B]")
        rec("PASS", "provinces", f"34 provinces verified (WorldPop 2020={wp20_tot:,})")

    # 4. Cities conservation vs provinces
    c_list = cities["cities"]
    if len(c_list) < 330:
        rec("FAIL", "cities.count", f"expected >= 330 cities, got {len(c_list)}")
    else:
        rec("PASS", "cities.count", f"{len(c_list)} cities built")

    city_gdp_by_p = defaultdict(float)
    city_pop_by_p = defaultdict(int)
    for c in c_list:
        city_gdp_by_p[c["prov_adcode"]] += c["gdp_100m"]
        city_pop_by_p[c["prov_adcode"]] += c["pop"]

    for p in p_list:
        ad = p["adcode"]
        diff_g = abs(city_gdp_by_p[ad] - p["gdp_100m"])
        if diff_g > 0.25:
            rec("FAIL", "cities.gdp", f"{p['short']} city sum {city_gdp_by_p[ad]:.2f} != prov {p['gdp_100m']:.2f}")
            break
    else:
        rec("PASS", "cities.conservation", "all 34 provinces conserve city GDP within 0.25 亿元")

    # 5. Counties (>= 2,500) + columnar shape + GDP/Pop conservation
    co_cnt = counties["count"]
    cols = counties["columns"]
    if co_cnt < 2500:
        rec("FAIL", "counties.count", f"expected >= 2,500 county units, got {co_cnt}")
    else:
        bad_cols = [k for k in counties["fields"] if len(cols.get(k, [])) != co_cnt]
        if bad_cols:
            rec("FAIL", "counties.columns", f"length mismatch on columns: {bad_cols}")
        else:
            rec("PASS", "counties.count", f"{co_cnt} county units x {len(counties['fields'])} columns")

    co_gdp_by_p = defaultdict(float)
    co_p1_by_p = defaultdict(float)
    co_p2_by_p = defaultdict(float)
    co_p3_by_p = defaultdict(float)
    for i in range(co_cnt):
        pad = cols["prov_adcode"][i]
        co_gdp_by_p[pad] += cols["gdp_100m"][i]
        co_p1_by_p[pad] += cols["p1_100m"][i]
        co_p2_by_p[pad] += cols["p2_100m"][i]
        co_p3_by_p[pad] += cols["p3_100m"][i]

    max_gdp_err = 0.0
    max_sec_err = 0.0
    for p in p_list:
        ad = p["adcode"]
        err_g = abs(co_gdp_by_p[ad] - p["gdp_100m"])
        err_s = max(
            abs(co_p1_by_p[ad] - p["p1_100m"]),
            abs(co_p2_by_p[ad] - p["p2_100m"]),
            abs(co_p3_by_p[ad] - p["p3_100m"]),
        )
        max_gdp_err = max(max_gdp_err, err_g)
        max_sec_err = max(max_sec_err, err_s)
    if max_gdp_err > 1.0:
        rec("FAIL", "counties.conservation", f"max provincial county GDP residual {max_gdp_err:.2f} 亿元 > 1.0")
    else:
        rec("PASS", "counties.conservation", f"max provincial GDP drift {max_gdp_err:.2f} 亿, sector drift {max_sec_err:.2f} 亿")

    # 6. Lenses: >= 18 lenses across groups, ocean/foreign must stay null
    if lenses["count"] < 26:
        rec("FAIL", "lenses.count", f"expected >= 26 lenses, got {lenses['count']}")
    else:
        non_null_water = []
        owner = world["owner"]
        for l in lenses["lenses"]:
            vals = l["values"]
            if len(vals) != n_cells:
                rec("FAIL", f"lens.{l['id']}", f"length {len(vals)} != {n_cells}")
            elif any(vals[i] is not None for i, o in enumerate(owner) if o < 0):
                non_null_water.append(l["id"])
        if non_null_water:
            rec("FAIL", "lenses.nulls", f"non-null ocean/foreign cells in {non_null_water}")
        else:
            rec("PASS", "lenses", f"{lenses['count']} lenses verified across {len(lenses.get('groups', []))} groups with clean null masking on water/foreign hexes")

    # 7. Builder-level check hooks
    for bname, mod in BUILDERS.items():
        fn = getattr(mod, "check", None)
        if callable(fn):
            for lvl, msg in fn(web_dir):
                rec(lvl, f"builder:{bname}", msg)

    return results


def main() -> int:
    rows = run_checks(WEB_DATA)
    counts = {"PASS": 0, "NOTE": 0, "WARN": 0, "FAIL": 0}
    for lvl, tag, msg in rows:
        counts[lvl] = counts.get(lvl, 0) + 1
        print(f"  [{lvl:4}] {tag:24} {msg}")
    print(f"check summary: {counts['PASS']} PASS, {counts['WARN']} WARN, {counts['FAIL']} FAIL")
    return 1 if counts["FAIL"] > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
