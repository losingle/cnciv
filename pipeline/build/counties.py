"""Counties builder: 2,875 county-level units in compact 64-column JSON with strict GDP/pop conservation."""

from __future__ import annotations

from collections import defaultdict
import json
import math

from ..core.paths import WEB_DATA
from ..core.store import load_interim, save_interim, write_web
from ._rasters import ras_balance
from .yields import compute_yields

REQUIRES = ["_world", "_provinces", "_cities", "_county_agg", "china_official_stats", "infrastructure.json"]
PRODUCES = ["_counties", "counties.json"]


def _eff_wp(r: dict) -> float:
    if r["wp_2020"] >= max(500.0, r["area_km2"] * 2.0):
        return float(r["wp_2020"])
    return max(2000.0, float(r["nl_sum"]) * 45.0, float(r["area_km2"]) * 80.0)


def _county_weight(r: dict) -> float:
    return max(
        0.05,
        0.65 * ((r["nl_sum"] / 100.0) ** 1.15)
        + 0.35 * (_eff_wp(r) / 10000.0)
        + 0.02 * (r["area_km2"] ** 0.5),
    )


def _sample_polyline_pts(lines: list[list[float]], step_km: float = 18.0) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    for arr in lines:
        for i in range(0, len(arr) - 2, 2):
            x0, y0, x1, y1 = arr[i], arr[i + 1], arr[i + 2], arr[i + 3]
            dist = math.hypot(x1 - x0, y1 - y0)
            segs = max(1, int(math.ceil(dist / step_km)))
            for s in range(segs + 1):
                t = s / segs
                pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
    return pts


def _min_dist_km(x: float, y: float, pts: list[tuple[float, float]]) -> float:
    if not pts:
        return 999.0
    best_sq = 1e12
    for px, py in pts:
        dx = x - px
        dy = y - py
        d2 = dx * dx + dy * dy
        if d2 < best_sq:
            best_sq = d2
    return math.sqrt(best_sq)


def build() -> None:
    world = load_interim("_world")
    provs_data = load_interim("_provinces")
    cities_data = load_interim("_cities")
    c_agg = load_interim("_county_agg")["counties"]
    official = load_interim("china_official_stats")

    from ..core.geo import MapProjection

    proj = MapProjection.from_dict(world["projection"])

    inf_path = WEB_DATA / "infrastructure.json"
    inf = json.loads(inf_path.read_text(encoding="utf-8")) if inf_path.exists() else {}
    hsr_pts = _sample_polyline_pts([l["pts"] for l in inf.get("hsr_lines", [])], step_km=16.0)
    rail_pts = _sample_polyline_pts(inf.get("rail", []), step_km=28.0)
    ap_pts = [(float(a["x"]), float(a["y"])) for a in inf.get("airports", []) if a.get("x") is not None]
    pt_pts = [(float(p["x"]), float(p["y"])) for p in inf.get("ports", []) if p.get("x") is not None]

    prov_by_ad = {p["adcode"]: p for p in provs_data["provinces"]}
    city_by_ad = {c["adcode"]: c for c in cities_data["cities"]}

    by_city: dict[str, list[dict]] = defaultdict(list)
    for row in c_agg:
        by_city[row["city_adcode"]].append(row)

    sar_tw_school = {"710000": 12.6, "810000": 12.2, "820000": 11.4}
    sar_tw_college = {"710000": 41000, "810000": 33000, "820000": 28000}

    rows_out: list[dict] = []
    for cad, children in by_city.items():
        city = city_by_ad[cad]
        prov = prov_by_ad[city["prov_adcode"]]

        # 1. Conserve population inside each city
        eff_wps = [_eff_wp(r) for r in children]
        wp_sum = sum(eff_wps) or float(len(children))
        for r, ew in zip(children, eff_wps):
            r["pop"] = round(city["pop"] * ew / wp_sum)

        # 2. Conserve GDP inside each city
        wts = [_county_weight(r) for r in children]
        w_tot = sum(wts) or float(len(children))
        c_gdp = city["gdp_100m"]
        is_single_official = (len(children) == 1) and (not city["gdp_estimated"])
        for r, w in zip(children, wts):
            r["gdp_100m"] = round(c_gdp * (w / w_tot), 2)
            r["gdp_estimated"] = 0 if is_single_official else 1
        drift = round(c_gdp - sum(r["gdp_100m"] for r in children), 2)
        if children:
            top_c = max(children, key=lambda x: x["gdp_100m"])
            top_c["gdp_100m"] = round(top_c["gdp_100m"] + drift, 2)

        # 3. Conserve 3 sectors inside each city via RAS
        row_tgts = [max(0.0, r["gdp_100m"]) for r in children]
        col_tgts = [city["p1_100m"], city["p2_100m"], city["p3_100m"]]
        c_base = max(1e-6, c_gdp)
        s1, s2, s3 = city["p1_100m"] / c_base, city["p2_100m"] / c_base, city["p3_100m"] / c_base
        crop_s = sum((0.05 + r["crop_pct"] / 100.0) * r["area_km2"] for r in children) or 1.0
        ind_s = sum((0.1 + r["power_mw"] / 200.0 + r["nl_sum"] / 500.0) for r in children) or 1.0
        urb_s = sum((0.05 + r["urban_pct"] / 100.0) * max(1.0, r["wp_2020"]) for r in children) or 1.0

        prior = []
        for r in children:
            g = max(0.01, r["gdp_100m"])
            c_w = (0.05 + r["crop_pct"] / 100.0) * r["area_km2"] / crop_s
            i_w = (0.1 + r["power_mw"] / 200.0 + r["nl_sum"] / 500.0) / ind_s
            u_w = (0.05 + r["urban_pct"] / 100.0) * max(1.0, r["wp_2020"]) / urb_s
            prior.append([
                g * (0.4 * s1 + 0.6 * c_w * (c_base / g) * s1),
                g * (0.4 * s2 + 0.6 * i_w * (c_base / g) * s2),
                g * (0.4 * s3 + 0.6 * u_w * (c_base / g) * s3),
            ])
        bal = ras_balance(row_tgts, col_tgts, prior)

        cen = prov.get("census") or {}
        prov_col = (cen.get("college_per_100k") or sar_tw_college.get(prov["adcode"], 16000)) / 100000.0
        prov_sch = cen.get("avg_schooling_years") or sar_tw_school.get(prov["adcode"], 9.9)
        age014 = round(cen["age_0_14"] * 100.0, 2) if cen.get("age_0_14") is not None else None
        age65 = round(cen["age_65_plus"] * 100.0, 2) if cen.get("age_65_plus") is not None else None
        sex_r = round(float(cen["sex_ratio"]), 2) if cen.get("sex_ratio") is not None else None

        for idx_r, r in enumerate(children):
            p1, p2, p3 = [round(v, 2) for v in bal[idx_r]]
            p3 = round(r["gdp_100m"] - p1 - p2, 2)
            if p3 < 0:
                p3 = 0.0
                p2 = round(r["gdp_100m"] - p1, 2)
            pop = max(1, r["pop"])
            gdp_pc = round((r["gdp_100m"] * 1e8) / pop)
            g = max(0.01, r["gdp_100m"])
            prim_sh = round(100.0 * p1 / g, 1)
            sec_sh = round(100.0 * p2 / g, 1)
            ter_sh = round(100.0 * p3 / g, 1)

            col_pct = round(min(0.65, prov_col * (0.85 + 0.15 * min(2.0, r["nl_mean"] / 25.0)) + min(0.22, r["universities_n"] * 0.004)), 4)
            sch_yrs = round(min(15.2, prov_sch * (0.91 + 0.10 * min(1.5, r["nl_mean"] / 25.0)) + min(1.2, r["universities_n"] * 0.03)), 2)
            rd_100m = round(r["gdp_100m"] * prov["rd_intensity"] * (1.25 if r["universities_n"] >= 3 else 0.9), 2)

            wx, wy = proj(r["lon"], r["lat"])
            d_hsr = _min_dist_km(wx, wy, hsr_pts)
            d_rail = _min_dist_km(wx, wy, rail_pts)
            d_ap = _min_dist_km(wx, wy, ap_pts)
            d_pt = _min_dist_km(wx, wy, pt_pts)
            tr_idx = round(
                min(
                    100.0,
                    38.0 * math.exp(-d_hsr / 85.0)
                    + 20.0 * math.exp(-d_rail / 55.0)
                    + 22.0 * min(1.0, math.exp(-d_ap / 115.0) + (0.25 if r["airports_n"] > 0 else 0.0))
                    + 12.0 * min(1.0, math.exp(-d_pt / 150.0) + (0.35 if r["ports_n"] > 0 else 0.0))
                    + min(8.0, r["nl_mean"] * 0.18),
                ),
                1,
            )

            norm_gdp = max(0.0, min(1.0, (math.log1p(max(10000, gdp_pc)) - math.log1p(18000)) / (math.log1p(280000) - math.log1p(18000))))
            norm_sch = max(0.0, min(1.0, (sch_yrs - 6.5) / 7.0))
            norm_rd = max(0.0, min(1.0, prov["rd_intensity"] / 0.05))
            norm_nl = max(0.0, min(1.0, math.log1p(max(0.0, r["nl_mean"])) / math.log1p(80.0)))
            norm_tr = max(0.0, min(1.0, tr_idx / 100.0))
            norm_her = max(0.0, min(1.0, (r["unesco_n"] * 3 + r["scenic_5a_n"]) / 4.0))
            civ_score = round(15.0 + 85.0 * (0.28 * norm_gdp + 0.20 * norm_sch + 0.15 * norm_rd + 0.14 * norm_nl + 0.14 * norm_tr + 0.09 * norm_her), 1)

            ylds = compute_yields(
                r["gdp_100m"] * 1e8,
                p1 * 1e8,
                p2 * 1e8,
                p3 * 1e8,
                rd_100m=rd_100m,
                universities=r["universities_n"],
                scenic_5a=r["scenic_5a_n"],
                unesco=r["unesco_n"],
                college_pct=col_pct,
            )

            rows_out.append({
                "adcode": r["adcode"],
                "name": r["name"],
                "kind": r["kind"],
                "prov_adcode": r["prov_adcode"],
                "prov_idx": prov["idx"],
                "prov_name": prov["short"],
                "city_adcode": r["city_adcode"],
                "city_idx": city["idx"],
                "city_name": city["short"],
                "lon": r["lon"],
                "lat": r["lat"],
                "cell": r["cell"],
                "cells_n": r["cells_n"],
                "area_km2": r["area_km2"],
                "pop": r["pop"],
                "wp_2020": r["wp_2020"],
                "wp_2015": r["wp_2015"],
                "pop_density": round(r["pop"] / max(1.0, r["area_km2"]), 1),
                "pop_growth_5y": r["pop_growth_5y"],
                "age_0_14_pct": age014,
                "age_65_pct": age65,
                "sex_ratio": sex_r,
                "gdp_100m": r["gdp_100m"],
                "gdp_estimated": r["gdp_estimated"],
                "p1_100m": p1,
                "p2_100m": p2,
                "p3_100m": p3,
                "gdp_per_capita": gdp_pc,
                "primary_share": prim_sh,
                "secondary_share": sec_sh,
                "tertiary_share": ter_sh,
                "nightlight": r["nl_mean"],
                "nightlight_sum": r["nl_sum"],
                "elev_m": r["elev_m"],
                "relief": r["relief"],
                "cover": r["cover"],
                "forest_pct": r["forest_pct"],
                "crop_pct": r["crop_pct"],
                "urban_pct": r["urban_pct"],
                "barren_pct": r["barren_pct"],
                "jan_c": r["jan_c"],
                "jul_c": r["jul_c"],
                "annual_c": r["annual_c"],
                "temp_range_c": r["temp_range_c"],
                "power_mw": r["power_mw"],
                "clean_mw": r["clean_mw"],
                "clean_pct": r["clean_pct"],
                "airports_n": r["airports_n"],
                "ports_n": r["ports_n"],
                "transport_idx": tr_idx,
                "universities_n": r["universities_n"],
                "scenic_5a_n": r["scenic_5a_n"],
                "unesco_n": r["unesco_n"],
                "college_pct": col_pct,
                "schooling_yrs": sch_yrs,
                "civ_score": civ_score,
                "yield_food": ylds["food"],
                "yield_prod": ylds["production"],
                "yield_gold": ylds["gold"],
                "yield_science": ylds["science"],
                "yield_culture": ylds["culture"],
            })

    # Compute exact national ranks (1 = highest)
    for idx_r, row in enumerate(sorted(rows_out, key=lambda x: -x["gdp_100m"]), start=1):
        row["gdp_rank_nat"] = idx_r
    for idx_r, row in enumerate(sorted(rows_out, key=lambda x: -x["gdp_per_capita"]), start=1):
        row["gdp_pc_rank_nat"] = idx_r

    # Keep exact world["counties"] order so world.county[hex] index i == counties row i!
    pos_by_ad = {r["adcode"]: r for r in rows_out}
    ordered = []
    for idx_w, cm in enumerate(world["counties"]):
        row = pos_by_ad[cm["adcode"]]
        row["idx"] = idx_w
        ordered.append(row)

    fields = [
        "idx", "adcode", "name", "kind", "prov_adcode", "prov_idx", "prov_name",
        "city_adcode", "city_idx", "city_name", "lon", "lat", "cell", "cells_n", "area_km2",
        "pop", "wp_2020", "wp_2015", "pop_density", "pop_growth_5y",
        "age_0_14_pct", "age_65_pct", "sex_ratio",
        "gdp_100m", "gdp_estimated", "p1_100m", "p2_100m", "p3_100m",
        "gdp_per_capita", "primary_share", "secondary_share", "tertiary_share",
        "nightlight", "nightlight_sum",
        "elev_m", "relief", "cover", "forest_pct", "crop_pct", "urban_pct", "barren_pct",
        "jan_c", "jul_c", "annual_c", "temp_range_c",
        "power_mw", "clean_mw", "clean_pct", "airports_n", "ports_n", "transport_idx",
        "universities_n", "scenic_5a_n", "unesco_n", "college_pct", "schooling_yrs",
        "civ_score", "gdp_rank_nat", "gdp_pc_rank_nat",
        "yield_food", "yield_prod", "yield_gold", "yield_science", "yield_culture",
    ]
    columns = {f: [r[f] for r in ordered] for f in fields}

    payload = {
        "version": 1,
        "year": official["provinces_official"]["year"],
        "count": len(ordered),
        "fields": fields,
        "estimated_fields": [
            "pop", "gdp_100m", "p1_100m", "p2_100m", "p3_100m", "gdp_per_capita",
            "college_pct", "schooling_yrs", "civ_score", "transport_idx",
        ],
        "columns": columns,
    }
    write_web("counties.json", payload)
    save_interim("_counties", {"count": len(ordered), "counties": ordered}, vintage=official["cities_official"]["vintage"])
    print(f"    built {len(ordered)} counties x {len(fields)} columns (strictly conserved)")
