"""Shared raster & spatial aggregation helpers for China builders (non-builder helper module)."""

from __future__ import annotations

import math
import zlib
from collections import Counter, defaultdict
from dataclasses import dataclass

from ..core.geo import MapProjection, Shape, ShapeIndex
from ..core.hexgrid import HexGrid, hex_lattice
from ..core.paths import INTERIM
from ..core.store import load_interim


@dataclass
class RasterBundle:
    wp20_meta: dict
    wp20_mv: memoryview
    wp15_meta: dict
    wp15_mv: memoryview
    viirs: dict
    viirs_rows: list[bytes]
    climate: dict
    modis: dict


def load_rasters() -> RasterBundle:
    wp = load_interim("worldpop")["grids"]
    wp20_meta = wp["2020"]
    wp15_meta = wp["2015"]
    wp20_bytes = zlib.decompress((INTERIM / wp20_meta["bin"]).read_bytes())
    wp15_bytes = zlib.decompress((INTERIM / wp15_meta["bin"]).read_bytes())

    viirs = load_interim("viirs_nightlights")
    viirs_rows = [bytes.fromhex(h) for h in viirs["rows_hex"]]
    climate = load_interim("gibs_climate")
    modis = load_interim("modis_landcover")

    return RasterBundle(
        wp20_meta=wp20_meta,
        wp20_mv=memoryview(wp20_bytes).cast("f"),
        wp15_meta=wp15_meta,
        wp15_mv=memoryview(wp15_bytes).cast("f"),
        viirs=viirs,
        viirs_rows=viirs_rows,
        climate=climate,
        modis=modis,
    )


def sample_wp(meta: dict, mv: memoryview, lon: float, lat: float) -> float | None:
    col = int((lon - meta["lon0"]) / meta["dlon"])
    row = int((lat - meta["lat0"]) / meta["dlat"])
    if 0 <= col < meta["width"] and 0 <= row < meta["height"]:
        v = mv[row * meta["width"] + col]
        return float(v) if v >= 0.0 else None
    return None


def sample_viirs(viirs: dict, rows: list[bytes], lon: float, lat: float) -> float | None:
    col = int((lon - viirs["lon0"]) / viirs["dlon"])
    row = int((lat - viirs["lat0"]) / viirs["dlat"])
    if 0 <= col < viirs["width"] and 0 <= row < viirs["height"]:
        return float(rows[row][col])
    return None


def sample_climate(climate: dict, lon: float, lat: float) -> tuple[float | None, float | None]:
    col = int((lon - climate["lon0"]) / climate["dlon"])
    row = int((lat - climate["lat0"]) / climate["dlat"])
    if 0 <= col < climate["width"] and 0 <= row < climate["height"]:
        return climate["jan"][row][col], climate["jul"][row][col]
    return None, None


def sample_modis(modis: dict, lon: float, lat: float) -> str:
    col = int((lon - modis["lon0"]) / modis["dlon"])
    row = int((lat - modis["lat0"]) / modis["dlat"])
    if 0 <= col < modis["width"] and 0 <= row < modis["height"]:
        return modis["rows"][row][col]
    return "."


def hex_raster_agg(
    world: dict,
    rb: RasterBundle,
    spacing_km: float = 3.0,
) -> dict[str, list]:
    """Sample WorldPop 2015/2020, VIIRS nightlights, and MERRA-2 Jan/Jul temperatures onto the hex grid."""
    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    owner = world["owner"]
    n_cells = grid.size
    lattice = hex_lattice(grid.radius, spacing_km)

    wp20_sum = [0.0] * n_cells
    wp15_sum = [0.0] * n_cells

    def _accumulate_wp(meta: dict, mv: memoryview, out_arr: list[float], step: int = 2) -> None:
        w, h = meta["width"], meta["height"]
        lon0, lat0, dlon, dlat = meta["lon0"], meta["lat0"], meta["dlon"], meta["dlat"]
        w2 = step * step
        for r in range(0, h, step):
            lat = lat0 + (r + 0.5) * dlat
            if lat < 17.5 or lat > 54.5:
                continue
            row_off = r * w
            for c in range(0, w, step):
                v = mv[row_off + c]
                if v <= 0.0:
                    continue
                lon = lon0 + (c + 0.5) * dlon
                x, y = proj(lon, lat)
                hi = grid.cell_at(x, y)
                if 0 <= hi < n_cells:
                    out_arr[hi] += v * w2

    _accumulate_wp(rb.wp20_meta, rb.wp20_mv, wp20_sum, step=2)
    _accumulate_wp(rb.wp15_meta, rb.wp15_mv, wp15_sum, step=2)

    nl_mean: list[float | None] = [None] * n_cells
    jan_c: list[float | None] = [None] * n_cells
    jul_c: list[float | None] = [None] * n_cells

    for idx in range(n_cells):
        if owner[idx] < 0:
            continue
        cx, cy = grid.center_idx(idx)
        nls = []
        jans = []
        juls = []
        for dx, dy in lattice:
            lon, lat = proj.inverse(cx + dx, cy + dy)
            nl = sample_viirs(rb.viirs, rb.viirs_rows, lon, lat)
            if nl is not None:
                nls.append(nl)
            ja, ju = sample_climate(rb.climate, lon, lat)
            if ja is not None:
                jans.append(ja)
            if ju is not None:
                juls.append(ju)
        if nls:
            nl_mean[idx] = round(sum(nls) / len(nls), 2)
        if jans:
            jan_c[idx] = round(sum(jans) / len(jans), 2)
        if juls:
            jul_c[idx] = round(sum(juls) / len(juls), 2)
        if wp20_sum[idx] == 0.0:
            lon, lat = proj.inverse(cx, cy)
            v20 = sample_wp(rb.wp20_meta, rb.wp20_mv, lon, lat)
            if v20 and v20 > 0:
                wp20_sum[idx] = round(v20 * 10.0, 1)

    wp20_sum = [round(v, 1) for v in wp20_sum]
    wp15_sum = [round(v, 1) for v in wp15_sum]
    return {
        "wp20": wp20_sum,
        "wp15": wp15_sum,
        "nl": nl_mean,
        "jan_c": jan_c,
        "jul_c": jul_c,
    }


def norm_prov_name(name: str) -> str:
    s = (name or "").strip()
    for suf in ("维吾尔自治区", "壮族自治区", "回族自治区", "自治区", "特别行政区", "省", "市"):
        if s.endswith(suf) and len(s) > len(suf):
            s = s[: -len(suf)]
            break
    return s


def infer_county_kind(name: str) -> str:
    if name.endswith("市辖区") or name.endswith("新区") or (name.endswith("区") and not name.endswith("林区") and not name.endswith("矿区")):
        return "市辖区"
    if name.endswith("矿区"):
        return "矿区"
    if name.endswith("自治县"):
        return "自治县"
    if name.endswith("自治旗"):
        return "自治旗"
    if name.endswith("左旗") or name.endswith("右旗") or name.endswith("中旗") or name.endswith("后旗") or name.endswith("前旗") or name.endswith("旗"):
        return "旗"
    if name.endswith("市"):
        return "县级市"
    if name.endswith("县"):
        return "县"
    if name.endswith("特区") or name.endswith("林区"):
        return "特区/林区"
    return "区县"


def ras_balance(row_targets: list[float], col_targets: list[float], prior: list[list[float]], iters: int = 8) -> list[list[float]]:
    """Biproportional Iterative Proportional Fitting so row sums == row_targets and col sums == col_targets."""
    nrows = len(row_targets)
    ncols = len(col_targets)
    if nrows == 0 or ncols == 0:
        return []
    mat = [[max(1e-9, float(prior[r][c])) for c in range(ncols)] for r in range(nrows)]
    for _ in range(iters):
        for r in range(nrows):
            rs = sum(mat[r])
            tgt = max(0.0, row_targets[r])
            if rs > 0:
                f = tgt / rs
                for c in range(ncols):
                    mat[r][c] *= f
        for c in range(ncols):
            cs = sum(mat[r][c] for r in range(nrows))
            tgt = max(0.0, col_targets[c])
            if cs > 0:
                f = tgt / cs
                for r in range(nrows):
                    mat[r][c] *= f
    for r in range(nrows):
        rs = sum(mat[r])
        tgt = max(0.0, row_targets[r])
        if rs > 0:
            f = tgt / rs
            for c in range(ncols):
                mat[r][c] *= f
    return mat


def county_spatial_agg(
    bounds_counties: list[dict],
    world: dict,
    rb: RasterBundle,
    wri_plants: list[dict],
    airports: list[dict],
    sites_5a: list[dict],
    unis: list[dict],
    unesco_sites: list[dict],
    ports: list[dict],
) -> list[dict]:
    """Compute exact polygon areas, 1 km WorldPop, 2.5 km VIIRS, climate, and facility counts for all 2,844+ counties."""
    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])
    n_counties = len(bounds_counties)
    n_cells = grid.size

    shapes = [Shape([[proj(lon, lat) for lon, lat in ring] for ring in c["rings"]]) for c in bounds_counties]
    c_idx = ShapeIndex(shapes, cell_km=55.0)
    areas = [round(max(1.0, s.area_km2()), 2) for s in shapes]

    # Map hex cells -> primary/overlapping counties
    county_arr = world["county"]
    county_samples = world["county_samples"]
    cell_single_county = [-1] * n_cells
    c_cells: list[list[int]] = [[] for _ in range(n_counties)]
    for hi in range(n_cells):
        ci = county_arr[hi]
        if ci >= 0:
            c_cells[ci].append(hi)
        samps = county_samples[hi]
        if samps and len(set(samps)) == 1:
            cell_single_county[hi] = samps[0]

    # Centroid lon/lat + snap hex per county
    cent_lon = [0.0] * n_counties
    cent_lat = [0.0] * n_counties
    cent_cell = [-1] * n_counties
    for ci, c in enumerate(bounds_counties):
        if c.get("center"):
            lon, lat = c["center"][0], c["center"][1]
        elif shapes[ci].rings and shapes[ci].rings[0]:
            ring = shapes[ci].rings[0]
            mx = sum(p[0] for p in ring) / len(ring)
            my = sum(p[1] for p in ring) / len(ring)
            lon, lat = proj.inverse(mx, my)
        else:
            lon, lat = 105.0, 35.0
        cent_lon[ci] = round(lon, 4)
        cent_lat[ci] = round(lat, 4)
        x, y = proj(lon, lat)
        hc = grid.cell_at(x, y)
        if hc < 0 or world["owner"][hc] < 0:
            if c_cells[ci]:
                hc = c_cells[ci][0]
            elif hc >= 0:
                for _, cand in grid.ring_search(hc, max_rings=6):
                    if world["owner"][cand] >= 0:
                        hc = cand
                        break
            else:
                hc = 0
        cent_cell[ci] = hc

    # Fast WorldPop aggregation:
    # 1. Global pass with step=3 (~1.5M land pixels): assign to county in O(1) when hex has single county, else ShapeIndex
    # 2. Precise step=1 polygon pass for urban/compact counties < 1,500 km^2 (~1,400 units)
    wp20 = [0.0] * n_counties
    wp15 = [0.0] * n_counties
    large_mask = [a >= 1500.0 for a in areas]

    def _agg_wp_coarse(meta: dict, mv: memoryview, out_arr: list[float], step: int = 3) -> None:
        w, h = meta["width"], meta["height"]
        lon0, lat0, dlon, dlat = meta["lon0"], meta["lat0"], meta["dlon"], meta["dlat"]
        wt = step * step
        for r in range(0, h, step):
            lat = lat0 + (r + 0.5) * dlat
            if lat < 17.5 or lat > 54.5:
                continue
            row_off = r * w
            for c in range(0, w, step):
                v = mv[row_off + c]
                if v <= 0.0:
                    continue
                lon = lon0 + (c + 0.5) * dlon
                x, y = proj(lon, lat)
                hi = grid.cell_at(x, y)
                if 0 <= hi < n_cells:
                    ci = cell_single_county[hi]
                    if ci < 0:
                        ci = c_idx.locate(x, y)
                else:
                    ci = c_idx.locate(x, y)
                if ci >= 0 and large_mask[ci]:
                    out_arr[ci] += v * wt

    _agg_wp_coarse(rb.wp20_meta, rb.wp20_mv, wp20, step=3)
    _agg_wp_coarse(rb.wp15_meta, rb.wp15_mv, wp15, step=3)

    # Precise step=1 bbox pass for compact counties (< 1,500 km^2)
    def _agg_wp_fine_county(ci: int, meta: dict, mv: memoryview) -> float:
        shp = shapes[ci]
        x0, y0, x1, y1 = shp.bbox
        corners = [proj.inverse(x0, y0), proj.inverse(x1, y0), proj.inverse(x0, y1), proj.inverse(x1, y1)]
        lons = [p[0] for p in corners]
        lats = [p[1] for p in corners]
        c0 = max(0, int((min(lons) - meta["lon0"]) / meta["dlon"]) - 1)
        c1 = min(meta["width"] - 1, int((max(lons) - meta["lon0"]) / meta["dlon"]) + 1)
        r0 = max(0, int((max(lats) - meta["lat0"]) / meta["dlat"]) - 1)
        r1 = min(meta["height"] - 1, int((min(lats) - meta["lat0"]) / meta["dlat"]) + 1)
        tot = 0.0
        w = meta["width"]
        for r in range(r0, r1 + 1):
            lat = meta["lat0"] + (r + 0.5) * meta["dlat"]
            off = r * w
            for c in range(c0, c1 + 1):
                v = mv[off + c]
                if v <= 0.0:
                    continue
                lon = meta["lon0"] + (c + 0.5) * meta["dlon"]
                x, y = proj(lon, lat)
                if shp.contains(x, y):
                    tot += v
        return tot

    for ci in range(n_counties):
        if not large_mask[ci]:
            wp20[ci] = _agg_wp_fine_county(ci, rb.wp20_meta, rb.wp20_mv)
            wp15[ci] = _agg_wp_fine_county(ci, rb.wp15_meta, rb.wp15_mv)
            if wp20[ci] == 0.0:
                v = sample_wp(rb.wp20_meta, rb.wp20_mv, cent_lon[ci], cent_lat[ci])
                if v and v > 0:
                    wp20[ci] = v * areas[ci] * 0.5
                    wp15[ci] = (sample_wp(rb.wp15_meta, rb.wp15_mv, cent_lon[ci], cent_lat[ci]) or v) * areas[ci] * 0.5

    # VIIRS nightlights per county: coarse step=1 over 2.5km grid (~1.8M China pixels -> ~1.5s)
    nl_sum = [0.0] * n_counties
    nl_cnt = [0] * n_counties
    v_meta = rb.viirs
    vw, vh = v_meta["width"], v_meta["height"]
    vlon0, vlat0, vdlon, vdlat = v_meta["lon0"], v_meta["lat0"], v_meta["dlon"], v_meta["dlat"]
    for r in range(0, vh, 1):
        lat = vlat0 + (r + 0.5) * vdlat
        if lat < 17.5 or lat > 54.5:
            continue
        row_b = rb.viirs_rows[r]
        for c in range(0, vw, 1):
            lon = vlon0 + (c + 0.5) * vdlon
            if lon < 73.0 or lon > 135.5:
                continue
            lum = row_b[c]
            x, y = proj(lon, lat)
            hi = grid.cell_at(x, y)
            if 0 <= hi < n_cells:
                ci = cell_single_county[hi]
                if ci < 0:
                    ci = c_idx.locate(x, y)
            else:
                ci = c_idx.locate(x, y)
            if ci >= 0:
                nl_sum[ci] += lum
                nl_cnt[ci] += 1

    # Fallback VIIRS & climate at centroid for tiny districts where no 2.5km pixel hit inside polygon
    jan_list = [None] * n_counties
    jul_list = [None] * n_counties
    for ci in range(n_counties):
        if nl_cnt[ci] == 0:
            v = sample_viirs(v_meta, rb.viirs_rows, cent_lon[ci], cent_lat[ci])
            if v is not None:
                nl_sum[ci] = v * max(1.0, areas[ci] / 6.25)
                nl_cnt[ci] = max(1, int(round(areas[ci] / 6.25)))
        ja, ju = sample_climate(rb.climate, cent_lon[ci], cent_lat[ci])
        if ja is not None:
            jan_list[ci] = round(ja, 1)
        if ju is not None:
            jul_list[ci] = round(ju, 1)

    # Terrain & MODIS cover per county: use c_cells when present, else sample at centroid
    elev_m = [0] * n_counties
    rel_arr = [0] * n_counties
    cov_arr = [0] * n_counties
    for_pct = [0] * n_counties
    crop_pct = [0] * n_counties
    urb_pct = [0] * n_counties
    bar_pct = [0] * n_counties

    w_elev = world["elev"]
    w_rel = world["relief"]
    w_cov = world["cover"]
    w_pct = world["pct"]

    mod_map = {"d": 1, "e": 2, "x": 3, "s": 4, "g": 5, "p": 6, "c": 7, "v": 8, "u": 9, "b": 10, "i": 11}
    for ci in range(n_counties):
        cells = c_cells[ci]
        if cells:
            elev_m[ci] = round(sum(w_elev[h] for h in cells) / len(cells))
            rel_arr[ci] = Counter(w_rel[h] for h in cells).most_common(1)[0][0]
            valid_cov = [w_cov[h] for h in cells if w_cov[h] > 0]
            cov_arr[ci] = Counter(valid_cov).most_common(1)[0][0] if valid_cov else 7
            for_pct[ci] = round(sum(w_pct["forest"][h] for h in cells) / len(cells))
            crop_pct[ci] = round(sum(w_pct["crop"][h] for h in cells) / len(cells))
            urb_pct[ci] = round(sum(w_pct["developed"][h] for h in cells) / len(cells))
            bar_pct[ci] = round(sum(w_pct["barren"][h] for h in cells) / len(cells))
        else:
            hc = cent_cell[ci]
            elev_m[ci] = w_elev[hc] if hc >= 0 else 100
            rel_arr[ci] = w_rel[hc] if hc >= 0 else 0
            ch = sample_modis(rb.modis, cent_lon[ci], cent_lat[ci])
            cov_arr[ci] = mod_map.get(ch, w_cov[hc] if hc >= 0 else 9)
            if ch == "u":
                urb_pct[ci] = 75
            elif ch == "c":
                crop_pct[ci] = 70
            elif ch in ("d", "e", "x"):
                for_pct[ci] = 65
            elif hc >= 0:
                for_pct[ci] = w_pct["forest"][hc]
                crop_pct[ci] = w_pct["crop"][hc]
                urb_pct[ci] = w_pct["developed"][hc]
                bar_pct[ci] = w_pct["barren"][hc]

    # Point-in-polygon assignments for facilities
    pwr_mw = [0.0] * n_counties
    clean_mw = [0.0] * n_counties
    airports_n = [0] * n_counties
    ports_n = [0] * n_counties
    unis_n = [0] * n_counties
    scenic_n = [0] * n_counties
    unesco_n = [0] * n_counties

    def _locate_pt(lon: float, lat: float) -> int:
        x, y = proj(lon, lat)
        ci = c_idx.locate(x, y)
        if ci >= 0:
            return ci
        # Snap nearest centroid within 40 km for coastal ports/islands
        best_i, best_d = -1, 1600.0
        for j in range(n_counties):
            jx, jy = proj(cent_lon[j], cent_lat[j])
            d2 = (jx - x) ** 2 + (jy - y) ** 2
            if d2 < best_d:
                best_d = d2
                best_i = j
        return best_i

    clean_types = {"hydro", "nuclear", "wind", "solar", "biomass", "geothermal"}
    for pl in wri_plants:
        ci = _locate_pt(pl["lon"], pl["lat"])
        if ci >= 0:
            pwr_mw[ci] += pl["mw"]
            if pl["type"] in clean_types:
                clean_mw[ci] += pl["mw"]
    for ap in airports:
        ci = _locate_pt(ap["lon"], ap["lat"])
        if ci >= 0:
            airports_n[ci] += 1
    for pt in ports:
        ci = _locate_pt(pt["lon"], pt["lat"])
        if ci >= 0:
            ports_n[ci] += 1
    for u in unis:
        ci = _locate_pt(u["lon"], u["lat"])
        if ci >= 0:
            unis_n[ci] += 1
    for s in sites_5a:
        ci = _locate_pt(s["lon"], s["lat"])
        if ci >= 0:
            scenic_n[ci] += 1
    for u in unesco_sites:
        ci = _locate_pt(u["lon"], u["lat"])
        if ci >= 0:
            unesco_n[ci] += 1

    out = []
    for ci, c in enumerate(bounds_counties):
        w20 = round(wp20[ci])
        w15 = round(wp15[ci])
        g5 = round(100.0 * (w20 - w15) / w15, 2) if w15 > 100 else None
        nl_m = round(nl_sum[ci] / max(1, nl_cnt[ci]), 2)
        pw = round(pwr_mw[ci], 1)
        cmw = round(clean_mw[ci], 1)
        ja = jan_list[ci]
        ju = jul_list[ci]
        ann = round((ja + ju) / 2.0, 1) if (ja is not None and ju is not None) else None
        tr = round(ju - ja, 1) if (ja is not None and ju is not None) else None
        out.append({
            "adcode": c["adcode"],
            "name": c["name"],
            "prov_adcode": c["prov_adcode"],
            "city_adcode": c["city_adcode"],
            "kind": infer_county_kind(c["name"]),
            "lon": cent_lon[ci],
            "lat": cent_lat[ci],
            "cell": cent_cell[ci],
            "cells_n": len(c_cells[ci]),
            "area_km2": areas[ci],
            "wp_2020": w20,
            "wp_2015": w15,
            "pop_growth_5y": g5,
            "nl_mean": nl_m,
            "nl_sum": round(nl_sum[ci], 1),
            "elev_m": elev_m[ci],
            "relief": rel_arr[ci],
            "cover": cov_arr[ci],
            "forest_pct": for_pct[ci],
            "crop_pct": crop_pct[ci],
            "urban_pct": urb_pct[ci],
            "barren_pct": bar_pct[ci],
            "jan_c": ja,
            "jul_c": ju,
            "annual_c": ann,
            "temp_range_c": tr,
            "power_mw": pw,
            "clean_mw": cmw,
            "clean_pct": round(100.0 * cmw / pw, 1) if pw > 0 else 0.0,
            "airports_n": airports_n[ci],
            "ports_n": ports_n[ci],
            "universities_n": unis_n[ci],
            "scenic_5a_n": scenic_n[ci],
            "unesco_n": unesco_n[ci],
        })
    return out
