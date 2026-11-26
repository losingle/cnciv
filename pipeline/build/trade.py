"""Trade corridors builder: 40 major inter-city rail, Yangtze/coastal maritime, air, truck & UHV routes."""

from __future__ import annotations

import math

from ..core.geo import MapProjection
from ..core.store import load_interim, write_web

REQUIRES = ["_world", "_cities", "china_official_stats"]
PRODUCES = ["trade.json"]

MODES = {
    "rail": {"label": "高铁与铁路物流", "color": "#c94c38"},
    "water": {"label": "江海航运水道", "color": "#3d8792"},
    "air": {"label": "航空快运航线", "color": "#d8a446"},
    "truck": {"label": "高速公路货运", "color": "#649669"},
    "grid": {"label": "特高压西电东送", "color": "#7b6bb0"},
}


def _curved_arc(x0: float, y0: float, x1: float, y1: float, steps: int = 16, bend: float = 0.09) -> list[float]:
    mx, my = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    dx, dy = x1 - x0, y1 - y0
    dist = math.hypot(dx, dy)
    if dist < 1.0:
        return [round(x0, 1), round(y0, 1), round(x1, 1), round(y1, 1)]
    nx, ny = -dy / dist, dx / dist
    cx, cy = mx + nx * dist * bend, my + ny * dist * bend
    pts = []
    for k in range(steps + 1):
        t = k / steps
        mt = 1.0 - t
        px = mt * mt * x0 + 2.0 * mt * t * cx + t * t * x1
        py = mt * mt * y0 + 2.0 * mt * t * cy + t * t * y1
        pts.extend([round(px, 1), round(py, 1)])
    return pts


def build() -> None:
    world = load_interim("_world")
    cities_data = load_interim("_cities")["cities"]
    raw = load_interim("china_official_stats")["hsr_corridors"]["trade_corridors"]
    proj = MapProjection.from_dict(world["projection"])

    by_short = {c["short"]: c for c in cities_data}
    routes = []
    for i, r in enumerate(raw):
        ca = by_short.get(r["from"])
        cb = by_short.get(r["to"])
        if not ca or not cb:
            continue
        x0, y0 = proj(ca["lon"], ca["lat"])
        x1, y1 = proj(cb["lon"], cb["lat"])
        bend = 0.14 if r["mode"] == "air" else (0.10 if r["mode"] == "water" else 0.05)
        routes.append({
            "id": f"tr-{i}",
            "from": r["from"],
            "to": r["to"],
            "from_idx": ca["idx"],
            "to_idx": cb["idx"],
            "from_cell": ca["cell"],
            "to_cell": cb["cell"],
            "mode": r["mode"],
            "value_100m": r["value_100m"],
            "corridor": r["corridor"],
            "pts": _curved_arc(x0, y0, x1, y1, bend=bend),
        })

    payload = {
        "version": 1,
        "count": len(routes),
        "modes": MODES,
        "routes": routes,
        "total_value_100m": sum(r["value_100m"] for r in routes),
    }
    write_web("trade.json", payload)
    print(f"    built {len(routes)} inter-city trade & UHV corridors")
