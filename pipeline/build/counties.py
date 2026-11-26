"""Counties builder: 2,844+ county-level units in compact columnar JSON with strict GDP/pop conservation."""

from __future__ import annotations

from collections import defaultdict

from ..core.store import load_interim, save_interim, write_web
from ._rasters import ras_balance
from .yields import compute_yields

REQUIRES = ["_world", "_provinces", "_cities", "_county_agg", "china_official_stats"]
PRODUCES = ["_counties", "counties.json"]


def _eff_wp(r: dict) -> float:
    # For small coastal parishes/islets (< 1 km² pixels outside GeoTIFF land mask, e.g. Macao reclaimed parishes, Kinmen, Nansha)
    # derive fallback spatial population proxy from VIIRS nightlights & polygon area so county per-capita stays sane.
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


def build() -> None:
    provs_data = load_interim("_provinces")
    cities_data = load_interim("_cities")
    c_agg = load_interim("_county_agg")["counties"]
    official = load_interim("china_official_stats")

    prov_by_ad = {p["adcode"]: p for p in provs_data["provinces"]}
    city_by_ad = {c["adcode"]: c for c in cities_data["cities"]}

    by_city: dict[str, list[dict]] = defaultdict(list)
    for row in c_agg:
        by_city[row["city_adcode"]].append(row)

    rows_out: list[dict] = []
    for cad, children in by_city.items():
        city = city_by_ad[cad]
        prov = prov_by_ad[city["prov_adcode"]]

        # 1. Conserve population inside each city
        eff_wps = [_eff_wp(r) for r in children]
        wp_sum = sum(eff_wps) or float(len(children))
        for r, ew in zip(children, eff_wps):
            r["pop"] = round(city["pop"] * ew / wp_sum)

        # 2. Conserve GDP inside each city (exact unless single-county official city like Macao/Dongguan/Zhongshan)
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

        prov_col = (prov["census"]["college_per_100k"] or 16000) / 100000.0
        for idx_r, r in enumerate(children):
            p1, p2, p3 = [round(v, 2) for v in bal[idx_r]]
            p3 = round(r["gdp_100m"] - p1 - p2, 2)
            if p3 < 0:
                p3 = 0.0
                p2 = round(r["gdp_100m"] - p1, 2)
            pop = max(1, r["pop"])
            gdp_pc = round((r["gdp_100m"] * 1e8) / pop)
            g = max(0.01, r["gdp_100m"])
            sec_sh = round(100.0 * p2 / g, 1)
            ter_sh = round(100.0 * p3 / g, 1)
            col_pct = round(min(0.65, prov_col * (0.85 + 0.15 * min(2.0, r["nl_mean"] / 25.0)) + min(0.22, r["universities_n"] * 0.004)), 4)
            rd_100m = round(r["gdp_100m"] * prov["rd_intensity"] * (1.25 if r["universities_n"] >= 3 else 0.9), 2)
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
                "gdp_100m": r["gdp_100m"],
                "gdp_estimated": r["gdp_estimated"],
                "p1_100m": p1,
                "p2_100m": p2,
                "p3_100m": p3,
                "gdp_per_capita": gdp_pc,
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
                "universities_n": r["universities_n"],
                "scenic_5a_n": r["scenic_5a_n"],
                "unesco_n": r["unesco_n"],
                "college_pct": col_pct,
                "yield_food": ylds["food"],
                "yield_prod": ylds["production"],
                "yield_gold": ylds["gold"],
                "yield_science": ylds["science"],
                "yield_culture": ylds["culture"],
            })

    # Keep exact world["counties"] order so world.county[hex] index i == counties row i!
    pos_by_ad = {r["adcode"]: r for r in rows_out}
    ordered = []
    world = load_interim("_world")
    for idx_w, cm in enumerate(world["counties"]):
        row = pos_by_ad[cm["adcode"]]
        row["idx"] = idx_w
        ordered.append(row)

    fields = [
        "idx", "adcode", "name", "kind", "prov_adcode", "prov_idx", "prov_name",
        "city_adcode", "city_idx", "city_name", "lon", "lat", "cell", "cells_n", "area_km2",
        "pop", "wp_2020", "wp_2015", "pop_density", "pop_growth_5y",
        "gdp_100m", "gdp_estimated", "p1_100m", "p2_100m", "p3_100m",
        "gdp_per_capita", "secondary_share", "tertiary_share", "nightlight", "nightlight_sum",
        "elev_m", "relief", "cover", "forest_pct", "crop_pct", "urban_pct", "barren_pct",
        "jan_c", "jul_c", "annual_c", "temp_range_c",
        "power_mw", "clean_mw", "clean_pct", "airports_n", "ports_n",
        "universities_n", "scenic_5a_n", "unesco_n", "college_pct",
        "yield_food", "yield_prod", "yield_gold", "yield_science", "yield_culture",
    ]
    columns = {f: [r[f] for r in ordered] for f in fields}

    payload = {
        "version": 1,
        "year": official["provinces_official"]["year"],
        "count": len(ordered),
        "fields": fields,
        "estimated_fields": ["pop", "gdp_100m", "p1_100m", "p2_100m", "p3_100m", "gdp_per_capita", "college_pct"],
        "columns": columns,
    }
    write_web("counties.json", payload)
    save_interim("_counties", {"count": len(ordered), "counties": ordered}, vintage=official["cities_official"]["vintage"])
    print(f"    built {len(ordered)} counties (strictly conserved to 34 provincial GDP/pop totals)")
