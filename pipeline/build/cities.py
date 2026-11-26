"""Cities & Nation builder: ~360+ cities anchored to official 2024 bulletins + conserved county weights."""

from __future__ import annotations

from collections import defaultdict

from ..core.geo import MapProjection
from ..core.hexgrid import HexGrid
from ..core.store import load_interim, save_interim, write_web
from ._rasters import county_spatial_agg, load_rasters, ras_balance
from .yields import SECTORS, YIELDS, compute_yields

REQUIRES = [
    "_world",
    "_hex_rasters",
    "_provinces",
    "datav_boundaries",
    "china_official_stats",
    "worldpop",
    "viirs_nightlights",
    "gibs_climate",
    "wri_power",
    "ourairports",
    "china_5a",
    "china_universities",
    "unesco_whc",
    "geonames_cn",
    "worldbank_cn",
]
PRODUCES = ["_county_agg", "_cities", "cities.json", "nation.json"]


def _short_city(name: str) -> str:
    s = (name or "").strip()
    for suf in (
        "特别行政区",
        "哈尼族彝族自治州", "傣族景颇族自治州", "布依族苗族自治州", "苗族侗族自治州",
        "土家族苗族自治州", "藏族羌族自治州", "柯尔克孜自治州", "蒙古族藏族自治州",
        "蒙古自治州", "哈萨克自治州", "朝鲜族自治州", "白族自治州", "傣族自治州",
        "壮族苗族自治州", "傈僳族自治州", "藏族自治州", "彝族自治州", "回族自治州",
        "自治州", "地区", "盟", "市", "省",
    ):
        if s.endswith(suf) and len(s) > len(suf) + 1:
            return s[: -len(suf)]
    return s


def build() -> None:
    world = load_interim("_world")
    provs_data = load_interim("_provinces")
    bounds = load_interim("datav_boundaries")
    official = load_interim("china_official_stats")
    plants = load_interim("wri_power")["plants"]
    airports = load_interim("ourairports")["airports"]
    sites_5a = load_interim("china_5a")["sites"]
    unis = load_interim("china_universities")["sites"]
    unesco = load_interim("unesco_whc")["sites"]
    ports = official["hubs_official"]["ports"]
    ap_top = {a["city"]: a for a in official["hubs_official"]["airports_top40"]}
    geonames = load_interim("geonames_cn")["places"]

    grid = HexGrid.from_dict(world["grid"])
    proj = MapProjection.from_dict(world["projection"])

    # Build fast English lookup by short/pinyin match from GeoNames
    en_lookup: dict[str, str] = {}
    for g in geonames.values():
        if g["fcode"] in {"PPLC", "PPLA", "PPLA2"}:
            for alt in (g["alt"] or "").split(","):
                a = alt.strip()
                if a:
                    en_lookup.setdefault(a, g["name"])

    rb = load_rasters()
    c_agg = county_spatial_agg(
        bounds["counties"],
        world,
        rb,
        plants,
        airports,
        sites_5a,
        unis,
        unesco,
        ports,
    )
    save_interim("_county_agg", {"counties": c_agg}, vintage="Polygon-accurate 1km WorldPop + 2.5km VIIRS + MODIS + MERRA-2")

    # Group counties by city_adcode & province
    prov_by_ad = {p["adcode"]: p for p in provs_data["provinces"]}
    off_cities_by_ad = {c["adcode"]: c for c in official["cities_official"]["cities"]}
    off_cities_by_name = {c["name"]: c for c in official["cities_official"]["cities"]}
    top_uni_cities = defaultdict(int)
    for u in official["wonders_projects_resources"]["top_universities"]:
        top_uni_cities[u["city"]] += 1

    ports_by_city = defaultdict(float)
    for pt in ports:
        ports_by_city[pt["city"]] += pt["tonnage_mt"]
    pax_by_city = defaultdict(float)
    for a in official["hubs_official"]["airports_top40"]:
        pax_by_city[a["city"]] += a["pax_10k"]

    counties_by_city: dict[str, list[dict]] = defaultdict(list)
    for row in c_agg:
        counties_by_city[row["city_adcode"]].append(row)

    city_list_raw = bounds["cities"]
    seen_city_ad = {c["adcode"] for c in city_list_raw}
    # Ensure every county's city_adcode exists
    for row in c_agg:
        cad = row["city_adcode"]
        if cad not in seen_city_ad:
            seen_city_ad.add(cad)
            p_meta = prov_by_ad.get(row["prov_adcode"], {})
            city_list_raw.append({
                "adcode": cad,
                "name": row["name"] if cad == row["adcode"] else p_meta.get("short", row["name"]),
                "prov_adcode": row["prov_adcode"],
                "center": [row["lon"], row["lat"]],
                "is_municipality": False,
            })

    # Precompute county spatial weights for economic disaggregation
    def _county_weight(r: dict) -> float:
        return max(
            0.05,
            0.65 * ((r["nl_sum"] / 100.0) ** 1.15)
            + 0.35 * (r["wp_2020"] / 10000.0)
            + 0.02 * (r["area_km2"] ** 0.5),
        )

    # Assemble base city aggregations per province for conservation
    cities_by_prov: dict[str, list[dict]] = defaultdict(list)
    for idx, c in enumerate(city_list_raw):
        ad = c["adcode"]
        pad = c["prov_adcode"]
        p = prov_by_ad[pad]
        short = _short_city(c["name"])
        if ad == pad and p["short"]:
            short = p["short"]
        rows = counties_by_city.get(ad, [])

        area_km2 = round(sum(r["area_km2"] for r in rows), 1) if rows else p["area_km2"]
        wp20 = sum(r["wp_2020"] for r in rows) if rows else p["pop_2020_worldpop"]
        wp15 = sum(r["wp_2015"] for r in rows) if rows else p["pop_2015_worldpop"]
        g5 = round(100.0 * (wp20 - wp15) / wp15, 2) if wp15 > 100 else p["pop_growth_5y"]

        center = c.get("center")
        if not center and rows:
            center = [
                round(sum(r["lon"] * max(1, r["wp_2020"]) for r in rows) / max(1, sum(max(1, r["wp_2020"]) for r in rows)), 4),
                round(sum(r["lat"] * max(1, r["wp_2020"]) for r in rows) / max(1, sum(max(1, r["wp_2020"]) for r in rows)), 4),
            ]
        if not center:
            center = [p["center_lon"], p["center_lat"]]

        cx, cy = proj(center[0], center[1])
        cell = grid.cell_at(cx, cy)
        if cell < 0 or world["owner"][cell] < 0:
            cell = rows[0]["cell"] if rows and rows[0]["cell"] >= 0 else p["center_cell"]

        weight = sum(_county_weight(r) for r in rows) if rows else 1.0
        nl_sum = sum(r["nl_sum"] for r in rows)
        nl_mean = round(sum(r["nl_mean"] * r["area_km2"] for r in rows) / max(1.0, area_km2), 2) if rows else (p["nightlight_mean"] or 0.0)
        elev_m = round(sum(r["elev_m"] * r["area_km2"] for r in rows) / max(1.0, area_km2)) if rows else p["terrain"]["mean_elev_m"]
        jans = [r["jan_c"] for r in rows if r["jan_c"] is not None]
        juls = [r["jul_c"] for r in rows if r["jul_c"] is not None]
        jan_c = round(sum(jans) / len(jans), 1) if jans else p["climate"]["jan_c"]
        jul_c = round(sum(juls) / len(juls), 1) if juls else p["climate"]["jul_c"]

        crop_wt = sum((0.05 + r["crop_pct"] / 100.0) * r["area_km2"] for r in rows) if rows else 1.0
        urb_wt = sum((0.05 + r["urban_pct"] / 100.0) * max(1.0, r["wp_2020"]) for r in rows) if rows else 1.0
        ind_wt = sum((0.1 + r["power_mw"] / 200.0 + r["nl_sum"] / 500.0) for r in rows) if rows else 1.0

        cand_by_name = off_cities_by_name.get(short)
        off = off_cities_by_ad.get(ad) or (cand_by_name if cand_by_name and cand_by_name["adcode"][:2] == pad[:2] else None)
        en_name = p["en"] if ad == pad else (en_lookup.get(c["name"]) or en_lookup.get(short) or short)

        cities_by_prov[pad].append({
            "adcode": ad,
            "name": c["name"],
            "short": short,
            "en": en_name,
            "prov_adcode": pad,
            "prov_idx": p["idx"],
            "province": p["short"],
            "cell": cell,
            "lon": round(center[0], 4),
            "lat": round(center[1], 4),
            "is_capital": (short == p["capital"]) or (ad in {"110000", "310000", "120000", "500000", "810000", "820000", "710000"}),
            "is_municipality": bool(c.get("is_municipality")),
            "area_km2": area_km2,
            "county_count": len(rows),
            "wp_2020": round(wp20),
            "wp_2015": round(wp15),
            "pop_growth_5y": g5,
            "weight": weight,
            "nl_sum": round(nl_sum, 1),
            "nightlight": nl_mean,
            "elev_m": elev_m,
            "jan_c": jan_c,
            "jul_c": jul_c,
            "power_mw": round(sum(r["power_mw"] for r in rows), 1),
            "clean_mw": round(sum(r["clean_mw"] for r in rows), 1),
            "universities": sum(r["universities_n"] for r in rows),
            "scenic_5a": sum(r["scenic_5a_n"] for r in rows),
            "unesco": sum(r["unesco_n"] for r in rows),
            "airports_n": sum(r["airports_n"] for r in rows),
            "ports_mt": round(ports_by_city.get(short, 0.0), 1),
            "airport_pax_10k": round(pax_by_city.get(short, 0.0), 1),
            "crop_wt": crop_wt,
            "urb_wt": urb_wt,
            "ind_wt": ind_wt,
            "official": off,
        })

    # Reconcile GDP, Population, and 3 Sectors per province so sums == provincial official totals!
    final_cities: list[dict] = []
    for pad, clist in cities_by_prov.items():
        p = prov_by_ad[pad]
        p_gdp = p["gdp_100m"]
        p_pop = p["pop_10k"] * 10000.0

        # 1. Population conserved
        wp_tot = sum(max(1.0, c["wp_2020"]) for c in clist)
        for c in clist:
            c["pop"] = round(p_pop * max(1.0, c["wp_2020"]) / wp_tot)

        # 2. GDP anchored to official cities + conserved residual
        off_tot = sum(c["official"]["gdp_100m"] for c in clist if c["official"])
        unanchored = [c for c in clist if not c["official"]]
        if not unanchored:
            scale = (p_gdp / off_tot) if off_tot > 0 else 1.0
            for c in clist:
                c["gdp_100m"] = round(c["official"]["gdp_100m"] * scale, 2)
                c["gdp_estimated"] = False
        else:
            rem_gdp = max(0.0, p_gdp - off_tot)
            wt_sum = sum(c["weight"] for c in unanchored) or float(len(unanchored))
            for c in clist:
                if c["official"]:
                    c["gdp_100m"] = round(c["official"]["gdp_100m"], 2)
                    c["gdp_estimated"] = False
                else:
                    c["gdp_100m"] = round(rem_gdp * (c["weight"] / wt_sum), 2)
                    c["gdp_estimated"] = True
            # Fix rounding drift on largest unanchored city so official city totals remain intact
            drift = round(p_gdp - sum(c["gdp_100m"] for c in clist), 2)
            target_c = max(unanchored, key=lambda x: x["gdp_100m"])
            target_c["gdp_100m"] = round(target_c["gdp_100m"] + drift, 2)

        # 3. 3-sector RAS balancing across cities in province
        row_tgts = [max(0.0, c["gdp_100m"]) for c in clist]
        col_tgts = [p["p1_100m"], p["p2_100m"], p["p3_100m"]]
        s1 = p["p1_100m"] / max(1e-6, p_gdp)
        s2 = p["p2_100m"] / max(1e-6, p_gdp)
        s3 = p["p3_100m"] / max(1e-6, p_gdp)
        c_sum = sum(c["crop_wt"] for c in clist) or 1.0
        i_sum = sum(c["ind_wt"] for c in clist) or 1.0
        u_sum = sum(c["urb_wt"] for c in clist) or 1.0
        prior = []
        for c in clist:
            g = max(0.01, c["gdp_100m"])
            prior.append([
                g * (0.4 * s1 + 0.6 * (c["crop_wt"] / c_sum) * (p_gdp / g) * s1),
                g * (0.4 * s2 + 0.6 * (c["ind_wt"] / i_sum) * (p_gdp / g) * s2),
                g * (0.4 * s3 + 0.6 * (c["urb_wt"] / u_sum) * (p_gdp / g) * s3),
            ])
        bal = ras_balance(row_tgts, col_tgts, prior)

        for idx_c, c in enumerate(clist):
            p1, p2, p3 = [round(v, 2) for v in bal[idx_c]]
            # Exact sum adjustment to p3
            p3 = round(c["gdp_100m"] - p1 - p2, 2)
            if p3 < 0:
                p3 = 0.0
                p2 = round(c["gdp_100m"] - p1, 2)
            pop = max(1, c["pop"])
            gdp_pc = round((c["gdp_100m"] * 1e8) / pop)
            tier = 1 if c["gdp_100m"] >= 10000 or c["adcode"] in {"110000", "310000", "440300", "440100", "810000"} else (
                2 if c["gdp_100m"] >= 3500 or c["is_capital"] else 3
            )
            badge = c["official"]["badge"] if c["official"] else (
                f"{c['province']}省域副中心" if c["gdp_100m"] >= 2500 else f"{c['province']}地级重镇"
            )
            prov_col = (p["census"]["college_per_100k"] or 16000) / 100000.0
            uni_boost = min(0.20, c["universities"] * 0.002 + top_uni_cities.get(c["short"], 0) * 0.03)
            col_pct = round(min(0.55, prov_col + uni_boost), 4)
            rd_100m = round(c["gdp_100m"] * p["rd_intensity"] * (1.2 if c["universities"] >= 10 else 0.9), 2)
            inc_est = round(p["income"] * (0.75 + 0.25 * min(2.0, gdp_pc / max(1, p["gdp_per_capita"] or 80000))))

            ylds = compute_yields(
                c["gdp_100m"] * 1e8,
                p1 * 1e8,
                p2 * 1e8,
                p3 * 1e8,
                rd_100m=rd_100m,
                universities=c["universities"],
                scenic_5a=c["scenic_5a"],
                unesco=c["unesco"],
                college_pct=col_pct,
            )

            final_cities.append({
                "adcode": c["adcode"],
                "name": c["name"],
                "short": c["short"],
                "en": c["en"],
                "prov_adcode": c["prov_adcode"],
                "prov_idx": c["prov_idx"],
                "province": c["province"],
                "cell": c["cell"],
                "lon": c["lon"],
                "lat": c["lat"],
                "tier": tier,
                "badge": badge,
                "is_capital": c["is_capital"],
                "is_municipality": c["is_municipality"],
                "area_km2": c["area_km2"],
                "county_count": c["county_count"],
                "gdp_100m": c["gdp_100m"],
                "gdp_estimated": c["gdp_estimated"],
                "p1_100m": p1,
                "p2_100m": p2,
                "p3_100m": p3,
                "gdp_per_capita": gdp_pc,
                "pop": c["pop"],
                "wp_2020": c["wp_2020"],
                "wp_2015": c["wp_2015"],
                "pop_growth_5y": c["pop_growth_5y"],
                "nightlight": c["nightlight"],
                "elev_m": c["elev_m"],
                "jan_c": c["jan_c"],
                "jul_c": c["jul_c"],
                "power_mw": c["power_mw"],
                "clean_mw": c["clean_mw"],
                "ports_mt": c["ports_mt"],
                "airport_pax_10k": c["airport_pax_10k"],
                "airports_n": c["airports_n"],
                "universities": c["universities"],
                "scenic_5a": c["scenic_5a"],
                "unesco": c["unesco"],
                "college_pct": col_pct,
                "income_est": inc_est,
                "rd_100m_est": rd_100m,
                "yields": ylds,
            })

    # Sort cities by GDP descending and stamp stable idx
    final_cities.sort(key=lambda x: (-x["gdp_100m"], x["adcode"]))
    for i, c in enumerate(final_cities):
        c["idx"] = i

    cities_payload = {
        "version": 1,
        "year": official["provinces_official"]["year"],
        "count": len(final_cities),
        "cities": final_cities,
    }
    write_web("cities.json", cities_payload)
    save_interim("_cities", cities_payload, vintage=official["cities_official"]["vintage"])

    # Nation summary (nation.json)
    nat = official["provinces_official"]["national"]
    wb = load_interim("worldbank_cn")["indicators"]
    nation_payload = {
        "version": 1,
        "name": "中华人民共和国",
        "short": "中国",
        "en": "China",
        "capital": "北京",
        "year": official["provinces_official"]["year"],
        "stats": nat,
        "counts": {
            "provinces": provs_data["count"],
            "cities": len(final_cities),
            "counties": len(c_agg),
            "land_cells": sum(1 for o in world["owner"] if o >= 0),
        },
        "top_provinces": [
            {"short": p["short"], "adcode": p["adcode"], "gdp_100m": p["gdp_100m"], "pop_10k": p["pop_10k"]}
            for p in sorted(provs_data["provinces"], key=lambda x: -x["gdp_100m"])[:10]
        ],
        "top_cities": [
            {"short": c["short"], "adcode": c["adcode"], "gdp_100m": c["gdp_100m"], "tier": c["tier"], "badge": c["badge"]}
            for c in final_cities[:15]
        ],
        "yield_table": YIELDS,
        "sector_table": SECTORS,
        "worldbank_reference": wb,
        "methodology": {
            "projection": "China Albers Equal-Area Conic (lat1=25°, lat2=47°, lon0=105°, 25 km hex radius)",
            "gdp_disaggregation": "省级与 67 座主要城市采用 2024 年官方核算公报，其余地级市与 2,844+ 区县按 VIIRS 夜间灯光^1.15 (65%) + WorldPop 人口 (35%) + RAS 三产平衡模型严格守恒分解并显式标注 ≈。",
        },
    }
    write_web("nation.json", nation_payload)
    print(f"    built {len(final_cities)} cities & nation.json (official+conserved)")
