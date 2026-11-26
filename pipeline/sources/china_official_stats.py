"""Audited official Chinese statistical reference tables (pipeline/reference/*.json)."""

from __future__ import annotations

import json

from ..core.paths import REFERENCE
from ..core.source import Source, SourceInfo

REF_FILES = [
    "provinces_official.json",
    "cities_official.json",
    "hubs_official.json",
    "hsr_corridors.json",
    "wonders_projects_resources.json",
]


class ChinaOfficialStats(Source):
    info = SourceInfo(
        id="china_official_stats",
        title="《中国统计年鉴 2025》及交通运输部/民航局/国铁集团核准统计表",
        publisher="国家统计局、交通运输部、中国民用航空局、港澳台统计部门",
        homepage="https://www.stats.gov.cn/sj/ndsj/2025/indexch.htm",
        license="Public government statistics (audited reference compilation)",
        description="整理自《中国统计年鉴 2025》（2024 年度核算口径）、2024 年各省市统计公报、港澳台官方公报、"
        "交通运输部港口吞吐量公报、民航局机场生产统计公报及国家八纵八横高铁网规划，为省/市 GDP、收入、港空枢纽、国家公园及大国重器提供精确官方锚定。",
        used_for=["34 省级 GDP/三次产业/收入/粮食/研发", "主要城市 GDP 锚定", "Top 49 港口 & Top 42 机场", "八纵八横高铁与大国工程"],
    )

    def fetch(self, force: bool = False) -> None:
        # Local audited reference files under pipeline/reference/ are shipped with the repo.
        for fn in REF_FILES:
            p = REFERENCE / fn
            if not p.exists():
                raise FileNotFoundError(f"missing reference file: {p}")

    def process(self) -> dict:
        data = {fn.replace(".json", ""): json.loads((REFERENCE / fn).read_text(encoding="utf-8")) for fn in REF_FILES}
        data["vintage"] = "2024/2025 中国官方统计年鉴与部委公报核准集"
        data["_files"] = []
        return data
