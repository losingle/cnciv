"""Wonders builder: 61 UNESCO sites, 5 National Parks, 15 Curated Landmarks, 26 Top Universities + 5A."""

from __future__ import annotations

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web

REQUIRES = ["_world", "unesco_whc", "china_5a", "china_universities", "china_official_stats"]
PRODUCES = ["wonders.json"]


def _snap_cell(grid: HexGrid, proj: MapProjection, owner: list[int], lon: float, lat: float) -> tuple[int, float, float]:
    x, y = proj(lon, lat)
    c = grid.cell_at(x, y)
    if 0 <= c < grid.size and owner[c] >= 0:
        return c, round(x, 1), round(y, 1)
    if c >= 0:
        for _, cand in grid.ring_search(c, max_rings=5):
            if owner[cand] >= 0:
                return cand, round(x, 1), round(y, 1)
    return max(0, c), round(x, 1), round(y, 1)


def build() -> None:
    world = load_interim("_world")
    unesco = load_interim("unesco_whc")["sites"]
    sites_5a = load_interim("china_5a")["sites"]
    unis_raw = load_interim("china_universities")["sites"]
    official = load_interim("china_official_stats")["wonders_projects_resources"]

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    owner = world["owner"]
    provs = world["provinces"]

    def _prov_short(cell: int) -> str:
        pi = owner[cell] if 0 <= cell < len(owner) else -1
        return provs[pi]["short"] if pi >= 0 else ""

    items = []
    # 1. Curated Wonders & National Parks (priority pins)
    for lm in official["curated_landmarks"]:
        cell, x, y = _snap_cell(grid, proj, owner, lm["lon"], lm["lat"])
        items.append({
            "id": lm["id"],
            "name": lm["name"],
            "short": lm["short"],
            "kind": lm["kind"],  # natural | landmark | modern
            "tier": "wonder",
            "lon": lm["lon"],
            "lat": lm["lat"],
            "x": x,
            "y": y,
            "cell": cell,
            "province": _prov_short(cell),
            "note": lm["note"],
        })

    for npk in official["national_parks"]:
        cell, x, y = _snap_cell(grid, proj, owner, npk["lon"], npk["lat"])
        items.append({
            "id": npk["id"],
            "name": npk["name"],
            "short": npk["short"],
            "kind": "national_park",
            "tier": "park",
            "lon": npk["lon"],
            "lat": npk["lat"],
            "x": x,
            "y": y,
            "cell": cell,
            "province": npk["province"],
            "area_km2": npk["area_km2"],
            "note": npk["note"],
        })

    # 2. All 61 UNESCO World Heritage Sites
    unesco_out = []
    for u in unesco:
        cell, x, y = _snap_cell(grid, proj, owner, u["lon"], u["lat"])
        unesco_out.append({
            "id": f"whc-{u['id']}",
            "name": u["name_zh"],
            "name_en": u["name_en"],
            "category": u["category"],
            "year": u["year"],
            "area_ha": u["area_ha"],
            "lon": u["lon"],
            "lat": u["lat"],
            "x": x,
            "y": y,
            "cell": cell,
            "province": _prov_short(cell),
            "desc": u["desc_zh"],
        })

    # 3. 26 Top Universities (match coordinates from WGS-84 converted university database!)
    uni_coord = {}
    for ur in unis_raw:
        nm = ur["name"].strip()
        if nm and nm not in uni_coord:
            uni_coord[nm] = (ur["lon"], ur["lat"])

    # Deterministic fallback city anchors for C9/Top universities if name wording differs slightly
    city_fallback = {
        "香港大学": (114.137, 22.283),
        "台湾大学": (121.539, 25.017),
        "哈尔滨工业大学": (126.632, 45.743),
        "中国科学技术大学": (117.269, 31.838),
    }

    top_unis = []
    for i, tu in enumerate(official["top_universities"]):
        lonlat = uni_coord.get(tu["name"]) or city_fallback.get(tu["name"])
        if not lonlat:
            # Fuzzy prefix match
            for k, v in uni_coord.items():
                if tu["name"][:4] in k:
                    lonlat = v
                    break
        if not lonlat:
            lonlat = (116.40, 39.90)
        cell, x, y = _snap_cell(grid, proj, owner, lonlat[0], lonlat[1])
        top_unis.append({
            "id": f"uni-{i}",
            "name": tu["name"],
            "short": tu["short"],
            "city": tu["city"],
            "tier": tu["tier"],
            "rd_100m": tu["rd_100m"],
            "lon": round(lonlat[0], 4),
            "lat": round(lonlat[1], 4),
            "x": x,
            "y": y,
            "cell": cell,
            "province": _prov_short(cell),
        })

    # 4. 5A Scenic spots (compact summary list with hex cells)
    scenic_out = []
    for s in sites_5a:
        cell, x, y = _snap_cell(grid, proj, owner, s["lon"], s["lat"])
        scenic_out.append({
            "name": s["name"],
            "province": s["province"],
            "city": s["city"],
            "lon": s["lon"],
            "lat": s["lat"],
            "cell": cell,
        })

    payload = {
        "version": 1,
        "landmarks": items,
        "unesco": unesco_out,
        "top_universities": top_unis,
        "scenic_5a": scenic_out,
        "summary": {
            "landmarks": len(items),
            "unesco": len(unesco_out),
            "top_universities": len(top_unis),
            "scenic_5a": len(scenic_out),
        },
    }
    write_web("wonders.json", payload)
    print(f"    built {len(items)} landmarks/parks, {len(unesco_out)} UNESCO, {len(top_unis)} top unis, {len(scenic_out)} 5A")
