"""Citizens builder: workforce & demographic specialization per province & city from 7th Census + 3 sectors."""

from __future__ import annotations

from ..core.store import load_interim, write_web

REQUIRES = ["_provinces", "_cities", "china_official_stats"]
PRODUCES = ["citizens.json"]

ROLES = [
    {"id": "agri", "label": "农林粮仓", "yield": "food", "color": "#73aa5a"},
    {"id": "mfg", "label": "工造匠人", "yield": "production", "color": "#d68b40"},
    {"id": "trade", "label": "市井商贾", "yield": "gold", "color": "#dfc053"},
    {"id": "scholar", "label": "格物士人", "yield": "science", "color": "#4ba09c"},
    {"id": "artisan", "label": "文脉雅士", "yield": "culture", "color": "#a874ba"},
]


def _workforce_shares(p1: float, p2: float, p3: float, gdp: float, college_pct: float, scenic: int, unesco: int) -> dict[str, float]:
    g = max(1e-6, gdp)
    s1 = max(0.01, p1 / g)
    s2 = max(0.05, p2 / g)
    s3 = max(0.10, p3 / g)
    # Employment generally weights agriculture somewhat higher per yuan than GDP share
    w_agri = s1 * 1.45
    w_mfg = s2 * 1.05
    w_sci = s3 * (0.14 + 0.45 * min(0.5, college_pct))
    w_art = s3 * (0.09 + 0.015 * min(10, scenic + unesco * 2))
    w_trd = max(0.05, s3 - w_sci - w_art)
    tot = w_agri + w_mfg + w_trd + w_sci + w_art
    return {
        "agri": round(100.0 * w_agri / tot, 1),
        "mfg": round(100.0 * w_mfg / tot, 1),
        "trade": round(100.0 * w_trd / tot, 1),
        "scholar": round(100.0 * w_sci / tot, 1),
        "artisan": round(100.0 * w_art / tot, 1),
    }


def _slot_cards(shares: dict[str, float], pop: int, total_slots: int = 10) -> list[dict]:
    # Allocate integer citizen slots summing to total_slots proportionally
    counts = {r["id"]: round(total_slots * shares[r["id"]] / 100.0) for r in ROLES}
    drift = total_slots - sum(counts.values())
    if drift != 0:
        top_k = max(counts, key=lambda k: shares[k])
        counts[top_k] = max(0, counts[top_k] + drift)
    slots = []
    for r in ROLES:
        k = r["id"]
        n = counts[k]
        if n > 0:
            slots.append({
                "role": k,
                "label": r["label"],
                "yield": r["yield"],
                "color": r["color"],
                "slots": n,
                "share_pct": shares[k],
                "headcount_est": round(pop * shares[k] / 100.0),
            })
    return slots


def build() -> None:
    provs = load_interim("_provinces")["provinces"]
    cities = load_interim("_cities")["cities"]

    by_prov = {}
    for p in provs:
        cen = p["census"]
        col_pct = (cen["college_per_100k"] or 16000) / 100000.0
        sh = _workforce_shares(p["p1_100m"], p["p2_100m"], p["p3_100m"], p["gdp_100m"], col_pct, p["scenic_5a"], p["unesco"])
        pop = round(p["pop_10k"] * 10000)
        by_prov[p["adcode"]] = {
            "shares": sh,
            "slots": _slot_cards(sh, pop, total_slots=12),
            "age_0_14": cen["age_0_14"],
            "age_15_59": cen["age_15_59"],
            "age_60_plus": cen["age_60_plus"],
            "age_65_plus": cen["age_65_plus"],
            "college_pct": round(col_pct * 100.0, 2),
            "avg_schooling_years": cen["avg_schooling_years"],
        }

    by_city = {}
    for c in cities:
        sh = _workforce_shares(c["p1_100m"], c["p2_100m"], c["p3_100m"], c["gdp_100m"], c["college_pct"], c["scenic_5a"], c["unesco"])
        slots_n = 12 if c["tier"] == 1 else (10 if c["tier"] == 2 else 8)
        by_city[c["adcode"]] = {
            "shares": sh,
            "slots": _slot_cards(sh, c["pop"], total_slots=slots_n),
            "college_pct": round(c["college_pct"] * 100.0, 2),
            "pop_growth_5y": c["pop_growth_5y"],
        }

    payload = {
        "version": 1,
        "roles": ROLES,
        "by_province": by_prov,
        "by_city": by_city,
    }
    write_web("citizens.json", payload)
    print(f"    built citizen workforce profiles for {len(by_prov)} provinces & {len(by_city)} cities")
