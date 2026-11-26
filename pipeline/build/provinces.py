"""Provinces builder: 34 provincial units with 2024 NBS/SAR stats, 7th Census demographics, rasters & 4X yields."""

from __future__ import annotations

from collections import Counter

from ..core.geo import MapProjection, Shape, ShapeIndex
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, save_interim, write_web
from ._rasters import hex_raster_agg, load_rasters, norm_prov_name
from .yields import compute_yields

REQUIRES = [
    "_world",
    "datav_boundaries",
    "census_7th",
    "china_official_stats",
    "viirs_nightlights",
    "gibs_climate",
    "worldpop",
    "wri_power",
    "ourairports",
    "china_5a",
    "china_universities",
    "unesco_whc",
]
PRODUCES = ["_hex_rasters", "_provinces", "provinces.json"]

# Muted Song-painting mineral tint palette for the 34 provincial units
PROV_COLORS = [
    "#7ca39c", "#699891", "#8ea77c", "#749c85", "#9ab07c", "#6c8f9c",
    "#829f6e", "#5d877a", "#a2ae86", "#5e9791", "#78a478", "#91a66f",
    "#679184", "#8a9f8a", "#5f8c76", "#a8ad78", "#7aa188", "#658f74",
    "#71a296", "#81a886", "#649899", "#8d9868", "#769870", "#95a57a",
    "#6c947d", "#8ca39c", "#989d6d", "#ad9d73", "#7d99a3", "#a2966e",
    "#8f9d84", "#6b9d8b", "#8a8668", "#618b91",
]


def build() -> None:
    world = load_interim("_world")
    bounds = load_interim("datav_boundaries")
    census_raw = load_interim("census_7th")["provinces"]
    official = load_interim("china_official_stats")
    provs_off = official["provinces_official"]["provinces"]
    off_by_ad = {p["adcode"]: p for p in provs_off}
    ports = official["hubs_official"]["ports"]
    plants = load_interim("wri_power")["plants"]
    airports = load_interim("ourairports")["airports"]
    sites_5a = load_interim("china_5a")["sites"]
    unis = load_interim("china_universities")["sites"]
    unesco = load_interim("unesco_whc")["sites"]

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])

    # Compute hex rasters once and save for downstream builders
    rb = load_rasters()
    hr = hex_raster_agg(world, rb, spacing_km=3.0)
    save_interim("_hex_rasters", hr, vintage="WorldPop 2015/2020 + VIIRS + MERRA-2 on 25 km hex grid")

    # Normalize 7th Census map by short province name
    census_map = {norm_prov_name(k): v for k, v in census_raw.items()}

    # Build 34-province ShapeIndex to allocate point datasets cleanly
    prov_raw = bounds["provinces"]
    prov_shapes = [Shape([[proj(lon, lat) for lon, lat in r] for r in p["rings"]]) for p in prov_raw]
    prov_idx = ShapeIndex(prov_shapes, cell_km=120.0)
    prov_ad_to_i = {p["adcode"]: i for i, p in enumerate(prov_raw)}
    n_provs = len(prov_raw)

    def _find_prov(lon: float, lat: float) -> int:
        x, y = proj(lon, lat)
        pi = prov_idx.locate(x, y)
        if pi >= 0:
            return pi
        hc = grid.cell_at(x, y)
        if 0 <= hc < grid.size and world["owner"][hc] >= 0:
            return world["owner"][hc]
        return -1

    pwr_mw = [0.0] * n_provs
    clean_mw = [0.0] * n_provs
    unis_n = [0] * n_provs
    scenic_n = [0] * n_provs
    unesco_n = [0] * n_provs
    airports_n = [0] * n_provs
    ports_n = [0] * n_provs

    clean_types = {"hydro", "nuclear", "wind", "solar", "biomass", "geothermal"}
    for pl in plants:
        pi = _find_prov(pl["lon"], pl["lat"])
        if pi >= 0:
            pwr_mw[pi] += pl["mw"]
            if pl["type"] in clean_types:
                clean_mw[pi] += pl["mw"]
    for u in unis:
        pi = _find_prov(u["lon"], u["lat"])
        if pi >= 0:
            unis_n[pi] += 1
    for s in sites_5a:
        pi = _find_prov(s["lon"], s["lat"])
        if pi >= 0:
            scenic_n[pi] += 1
    for u in unesco:
        pi = _find_prov(u["lon"], u["lat"])
        if pi >= 0:
            unesco_n[pi] += 1
    for ap in airports:
        pi = _find_prov(ap["lon"], ap["lat"])
        if pi >= 0:
            airports_n[pi] += 1
    for pt in ports:
        pi = _find_prov(pt["lon"], pt["lat"])
        if pi >= 0:
            ports_n[pi] += 1

    # Aggregate hex metrics per province
    owner = world["owner"]
    prov_cells: list[list[int]] = [[] for _ in range(n_provs)]
    for idx, o in enumerate(owner):
        if 0 <= o < n_provs:
            prov_cells[o].append(idx)

    # Also compute exact polygon areas
    poly_areas = [round(max(1.0, s.area_km2()), 1) for s in prov_shapes]

    counties_per_prov = Counter(c["prov_adcode"] for c in world["counties"])
    out = []
    for i, p in enumerate(prov_raw):
        ad = p["adcode"]
        ref = off_by_ad[ad]
        short = ref["short"]
        cen = census_map.get(short, {})
        cells = prov_cells[i]

        center = p.get("center") or [105.0, 35.0]
        cx, cy = proj(center[0], center[1])
        c_cell = grid.cell_at(cx, cy)
        if c_cell < 0 or (cells and owner[c_cell] != i):
            c_cell = cells[len(cells) // 2] if cells else 0

        wp20_sum = round(sum(hr["wp20"][h] for h in cells))
        wp15_sum = round(sum(hr["wp15"][h] for h in cells))
        g5 = round(100.0 * (wp20_sum - wp15_sum) / wp15_sum, 2) if wp15_sum > 100 else None

        nls = [hr["nl"][h] for h in cells if hr["nl"][h] is not None]
        jans = [hr["jan_c"][h] for h in cells if hr["jan_c"][h] is not None]
        juls = [hr["jul_c"][h] for h in cells if hr["jul_c"][h] is not None]
        jan_avg = round(sum(jans) / len(jans), 1) if jans else None
        jul_avg = round(sum(juls) / len(juls), 1) if juls else None
        ann_avg = round((jan_avg + jul_avg) / 2.0, 1) if (jan_avg is not None and jul_avg is not None) else None
        range_c = round(jul_avg - jan_avg, 1) if (jan_avg is not None and jul_avg is not None) else None

        mean_el = round(sum(world["elev"][h] for h in cells) / len(cells)) if cells else 0
        max_el = max((world["elev_max"][h] for h in cells), default=0)
        for_pct = round(sum(world["pct"]["forest"][h] for h in cells) / len(cells), 1) if cells else 0.0
        crp_pct = round(sum(world["pct"]["crop"][h] for h in cells) / len(cells), 1) if cells else 0.0
        urb_pct = round(sum(world["pct"]["developed"][h] for h in cells) / len(cells), 1) if cells else 0.0
        bar_pct = round(sum(world["pct"]["barren"][h] for h in cells) / len(cells), 1) if cells else 0.0

        gdp_100m = ref["gdp_100m"]
        p1 = ref["p1"]
        p2 = ref["p2"]
        p3 = ref["p3"]
        pop_10k = ref["pop_10k"]
        gdp_pc = round((gdp_100m * 1e8) / (pop_10k * 1e4)) if pop_10k else None
        rd_int = ref["rd_intensity"]
        rd_100m = round(gdp_100m * rd_int, 2)

        col_100k = cen.get("college_per_100k")
        col_pct = (col_100k / 100000.0) if col_100k else 0.16
        ylds = compute_yields(
            gdp_100m * 1e8,
            p1 * 1e8,
            p2 * 1e8,
            p3 * 1e8,
            rd_100m=rd_100m,
            universities=unis_n[i],
            scenic_5a=scenic_n[i],
            unesco=unesco_n[i],
            college_pct=col_pct,
        )

        out.append({
            "idx": i,
            "adcode": ad,
            "abbr": ref["abbr"],
            "name": p["name"],
            "short": short,
            "en": ref["en"],
            "capital": ref["capital"],
            "color": PROV_COLORS[i % len(PROV_COLORS)],
            "area_km2": poly_areas[i],
            "hex_area_km2": round(len(cells) * grid.cell_area_km2, 1),
            "cells": len(cells),
            "county_count": counties_per_prov.get(ad, 0),
            "center_cell": c_cell,
            "center_lon": round(center[0], 4),
            "center_lat": round(center[1], 4),
            "gdp_100m": gdp_100m,
            "p1_100m": p1,
            "p2_100m": p2,
            "p3_100m": p3,
            "gdp_per_capita": gdp_pc,
            "pop_10k": pop_10k,
            "pop_2020_worldpop": wp20_sum,
            "pop_2015_worldpop": wp15_sum,
            "pop_growth_5y": g5,
            "income": ref["income"],
            "urbanization": ref["urbanization"],
            "rd_intensity": rd_int,
            "rd_100m": rd_100m,
            "grain_10kt": ref["grain_10kt"],
            "census": {
                "pop_2020": cen.get("pop_2020"),
                "age_0_14": cen.get("age_0_14"),
                "age_15_59": cen.get("age_15_59"),
                "age_60_plus": cen.get("age_60_plus"),
                "age_65_plus": cen.get("age_65_plus"),
                "sex_ratio": cen.get("sex_ratio"),
                "college_per_100k": col_100k,
                "avg_schooling_years": cen.get("avg_schooling_years"),
            },
            "terrain": {
                "mean_elev_m": mean_el,
                "max_elev_m": max_el,
                "forest_pct": for_pct,
                "crop_pct": crp_pct,
                "urban_pct": urb_pct,
                "barren_pct": bar_pct,
            },
            "climate": {
                "jan_c": jan_avg,
                "jul_c": jul_avg,
                "annual_c": ann_avg,
                "range_c": range_c,
            },
            "nightlight_mean": round(sum(nls) / len(nls), 2) if nls else None,
            "power_mw": round(pwr_mw[i], 1),
            "clean_mw": round(clean_mw[i], 1),
            "clean_pct": round(100.0 * clean_mw[i] / pwr_mw[i], 1) if pwr_mw[i] > 0 else 0.0,
            "universities": unis_n[i],
            "scenic_5a": scenic_n[i],
            "unesco": unesco_n[i],
            "airports": airports_n[i],
            "ports": ports_n[i],
            "yields": ylds,
        })

    payload = {
        "version": 1,
        "year": official["provinces_official"]["year"],
        "count": len(out),
        "national": official["provinces_official"]["national"],
        "provinces": out,
    }
    write_web("provinces.json", payload)
    save_interim("_provinces", payload, vintage=official["provinces_official"]["vintage"])
    print(f"    built {len(out)} provinces (WorldPop 2020 total={sum(p['pop_2020_worldpop'] for p in out):,})")
