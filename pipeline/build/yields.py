"""Shared yield-computation helpers translating Chinese economic & cultural figures into 4X yields."""

from __future__ import annotations

YIELDS = [
    {
        "key": "food",
        "icon": "y-food",
        "emoji": "🌾",
        "label": "粮仓",
        "en": "Food",
        "color": "#7bb661",
        "unit": "tons_or_cny",
        "description": "第一产业（农林牧渔业）增加值与粮食生产能力。省级数据取自《中国统计年鉴 2025》，地级与县级按耕地面积与第一产业权重守恒估算。",
    },
    {
        "key": "production",
        "icon": "y-production",
        "emoji": "⚙️",
        "label": "工造",
        "en": "Production",
        "color": "#d88d42",
        "unit": "cny",
        "description": "第二产业（工业与建筑业）年度增加值，反映制造业基地、能源矿产与重大工程建造实力。",
    },
    {
        "key": "gold",
        "icon": "y-gold",
        "emoji": "🪙",
        "label": "国库",
        "en": "Treasury (GDP)",
        "color": "#e5be53",
        "unit": "cny",
        "description": "地区生产总值（GDP，人民币现价），直接对应城邑财富产出力。省及主要城市采用统计公报核定值，其余市县以夜间灯光与人口模型守恒分解（标 ≈）。",
    },
    {
        "key": "science",
        "icon": "y-science",
        "emoji": "🔭",
        "label": "格物",
        "en": "Science",
        "color": "#4ea5a3",
        "unit": "score",
        "description": "科教研发指数：综合 R&D 经费投入（亿元）、高等院校与双一流科研资源、高学历人口比例（每十万人大专以上）计算。",
    },
    {
        "key": "culture",
        "icon": "y-culture",
        "emoji": "🏯",
        "label": "文脉",
        "en": "Culture",
        "color": "#b47ec8",
        "unit": "score",
        "description": "人文与文旅底蕴指数：综合世界遗产、国家 5A 级旅游景区及第三产业文化服务规模计算。",
    },
]

SECTORS = {
    "primary": "第一产业（农林牧渔）",
    "secondary": "第二产业（工业建筑）",
    "tertiary": "第三产业（服务金融科教）",
}


def compute_yields(
    gdp_cny: float | None,
    p1_cny: float | None,
    p2_cny: float | None,
    p3_cny: float | None,
    *,
    rd_100m: float = 0.0,
    universities: int = 0,
    scenic_5a: int = 0,
    unesco: int = 0,
    college_pct: float = 0.15,
) -> dict[str, float | None]:
    if gdp_cny is None:
        return {"food": None, "production": None, "gold": None, "science": None, "culture": None}
    food = round(p1_cny) if p1_cny is not None else None
    prod = round(p2_cny) if p2_cny is not None else None
    gold = round(gdp_cny)
    # Science score (comparable index: R&D in 10M RMB units + university/college boost)
    science = round(max(10.0, rd_100m * 10.0 + universities * 28.0 + (college_pct * 1000.0) * (gdp_cny / 1e11) * 0.4), 1)
    # Culture score (heritage + 5A + tertiary base)
    tertiary_100m = (p3_cny or gdp_cny * 0.5) / 1e8
    culture = round(max(10.0, unesco * 180.0 + scenic_5a * 42.0 + tertiary_100m * 0.15), 1)
    return {
        "food": food,
        "production": prod,
        "gold": gold,
        "science": science,
        "culture": culture,
    }
