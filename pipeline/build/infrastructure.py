"""Infrastructure builder: 49 MOT ports, 42 CAAC + OurAirports airports, 20 Eight-V-Eight-H HSR corridors."""

from __future__ import annotations

from ..core.geo import MapProjection, clip_polyline, simplify_polyline
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web

REQUIRES = ["_world", "_cities", "ourairports", "natural_earth", "china_official_stats"]
PRODUCES = ["infrastructure.json"]


def _snap_cell(grid: HexGrid, proj: MapProjection, owner: list[int], lon: float, lat: float) -> int:
    x, y = proj(lon, lat)
    c = grid.cell_at(x, y)
    if 0 <= c < grid.size and owner[c] >= 0:
        return c
    if c >= 0:
        for _, cand in grid.ring_search(c, max_rings=6):
            if owner[cand] >= 0:
                return cand
    return max(0, c)


def build() -> None:
    world = load_interim("_world")
    cities_data = load_interim("_cities")["cities"]
    airports_raw = load_interim("ourairports")["airports"]
    ne = load_interim("natural_earth")
    official = load_interim("china_official_stats")

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    owner = world["owner"]
    width, height = world["width"], world["height"]

    city_by_short = {c["short"]: c for c in cities_data}
    # Add extra node lookups for corridor waypoints not centered solely on city short names
    extra_nodes = {
        "雄安": (115.90, 39.05),
        "武夷山": (118.03, 27.75),
        "延安": (109.49, 36.59),
        "海拉尔": (119.77, 49.21),
        "万州": (108.41, 30.81),
        "格尔木": (94.90, 36.40),
        "那曲": (92.05, 31.48),
        "林芝": (94.36, 29.65),
        "日喀则": (88.88, 29.27),
        "台湾": (121.56, 25.04),
    }

    def _node_xy(label: str) -> tuple[float, float] | None:
        c = city_by_short.get(label)
        if c:
            return proj(c["lon"], c["lat"])
        if label in extra_nodes:
            return proj(*extra_nodes[label])
        return None

    # 1. Ports (49 major MOT 2024 coastal & river ports)
    ports = []
    for i, pt in enumerate(official["hubs_official"]["ports"]):
        x, y = proj(pt["lon"], pt["lat"])
        cell = _snap_cell(grid, proj, owner, pt["lon"], pt["lat"])
        ports.append({
            "id": f"port-{i}",
            "name": pt["name"],
            "city": pt["city"],
            "province": pt["province"],
            "kind": pt["kind"],
            "tonnage_mt": pt["tonnage_mt"],
            "teu_10k": pt["teu_10k"],
            "lon": pt["lon"],
            "lat": pt["lat"],
            "x": round(x, 1),
            "y": round(y, 1),
            "cell": cell,
        })

    # 2. Airports (OurAirports enriched with official CAAC Top-42 passenger stats)
    caac_by_iata = {a["iata"]: a for a in official["hubs_official"]["airports_top40"]}
    airports = []
    for ap in airports_raw:
        x, y = proj(ap["lon"], ap["lat"])
        if not (0 <= x <= width and 0 <= y <= height):
            continue
        cell = _snap_cell(grid, proj, owner, ap["lon"], ap["lat"])
        top = caac_by_iata.get(ap["iata"])
        airports.append({
            "iata": ap["iata"],
            "icao": ap["icao"],
            "name": top["name"] if top else ap["name"],
            "city": top["city"] if top else ap["city"],
            "type": ap["type"],
            "pax_10k": top["pax_10k"] if top else None,
            "lon": ap["lon"],
            "lat": ap["lat"],
            "x": round(x, 1),
            "y": round(y, 1),
            "cell": cell,
        })
    airports.sort(key=lambda a: (-(a["pax_10k"] or 0.0), a["type"] != "large_airport", a["name"]))

    # 3. Eight Vertical & Eight Horizontal HSR Corridors -> smooth Albers polylines
    hsr_lines = []
    for cor in official["hsr_corridors"]["corridors"]:
        pts = []
        nodes = []
        for cname in cor["cities"]:
            xy = _node_xy(cname)
            if xy:
                pts.append(xy)
                nodes.append(cname)
        if len(pts) >= 2:
            hsr_lines.append({
                "id": cor["id"],
                "name": cor["name"],
                "group": cor["group"],
                "cities": nodes,
                "pts": [round(v, 1) for p in pts for v in p],
            })

    # 4. Clipped Natural Earth roads & conventional rail inside China landmass
    rail_segs = []
    for r in ne["rail"]:
        if r["scalerank"] > 7:
            continue
        for line in r["lines"]:
            pts_km = [proj(lon, lat) for lon, lat in line]
            for piece in clip_polyline(pts_km, width, height):
                simp = simplify_polyline(piece, 10.0)
                if len(simp) >= 2:
                    rail_segs.append([round(v, 1) for p in simp for v in p])

    road_segs = []
    for rd in ne["roads"]:
        if rd["scalerank"] > 5 and not rd["expressway"]:
            continue
        for line in rd["lines"]:
            pts_km = [proj(lon, lat) for lon, lat in line]
            for piece in clip_polyline(pts_km, width, height):
                simp = simplify_polyline(piece, 12.0)
                if len(simp) >= 2:
                    road_segs.append([round(v, 1) for p in simp for v in p])

    payload = {
        "version": 1,
        "ports": ports,
        "airports": airports,
        "hsr_lines": hsr_lines,
        "rail": rail_segs,
        "roads": road_segs,
        "summary": {
            "ports": len(ports),
            "airports": len(airports),
            "caac_top_airports": len(caac_by_iata),
            "hsr_corridors": len(hsr_lines),
            "rail_segments": len(rail_segs),
            "road_segments": len(road_segs),
        },
    }
    write_web("infrastructure.json", payload)
    print(f"    built {len(ports)} ports, {len(airports)} airports, {len(hsr_lines)} HSR corridors, {len(rail_segs)} rail segs")
