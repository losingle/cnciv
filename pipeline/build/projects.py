"""Projects builder: 20 major Chinese national mega-projects & big-science facilities."""

from __future__ import annotations

from collections import Counter

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, write_web

REQUIRES = ["_world", "china_official_stats"]
PRODUCES = ["projects.json"]

CATEGORIES = {
    "space": {"label": "航天发射场", "emoji": "🚀", "color": "#2f6c78"},
    "hydro": {"label": "巨型水电枢纽", "emoji": "🌊", "color": "#3d8b8c"},
    "science": {"label": "大科学装置", "emoji": "🔬", "color": "#589588"},
    "water": {"label": "跨流域调水", "emoji": "💧", "color": "#458fa3"},
    "uhv": {"label": "特高压与沙戈荒基地", "emoji": "⚡", "color": "#d6943c"},
    "engineering": {"label": "超级交通工程", "emoji": "🌉", "color": "#b44734"},
}


def build() -> None:
    world = load_interim("_world")
    raw = load_interim("china_official_stats")["wonders_projects_resources"]["mega_projects"]

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    owner = world["owner"]
    provs = world["provinces"]

    projects = []
    for mp in raw:
        x, y = proj(mp["lon"], mp["lat"])
        cell = grid.cell_at(x, y)
        if cell < 0 or owner[cell] < 0:
            for _, cand in grid.ring_search(max(0, cell), max_rings=5):
                if owner[cand] >= 0:
                    cell = cand
                    break
        pi = owner[cell] if 0 <= cell < len(owner) else -1
        projects.append({
            "id": mp["id"],
            "name": mp["name"],
            "category": mp["category"],
            "category_label": CATEGORIES.get(mp["category"], {}).get("label", mp["category"]),
            "lon": mp["lon"],
            "lat": mp["lat"],
            "x": round(x, 1),
            "y": round(y, 1),
            "cell": cell,
            "province": provs[pi]["short"] if pi >= 0 else "",
            "detail": mp["detail"],
        })

    by_cat = Counter(p["category"] for p in projects)
    payload = {
        "version": 1,
        "count": len(projects),
        "categories": CATEGORIES,
        "projects": projects,
        "by_category": dict(by_cat),
    }
    write_web("projects.json", payload)
    print(f"    built {len(projects)} mega-projects across {len(by_cat)} categories")
