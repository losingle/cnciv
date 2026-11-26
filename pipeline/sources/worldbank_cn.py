"""World Bank API macroeconomic cross-check indicators for China."""

from __future__ import annotations

import json

from ..core.source import Source, SourceInfo

INDICATORS = {
    "gdp_usd": "NY.GDP.MKTP.CD",
    "pop_total": "SP.POP.TOTL",
    "urban_pct": "SP.URB.TOTL.IN.ZS",
    "rd_pct_gdp": "GB.XPD.RSDV.GD.ZS",
    "industry_pct_gdp": "NV.IND.TOTL.ZS",
    "services_pct_gdp": "NV.SRV.TOTL.ZS",
    "agri_pct_gdp": "NV.AGR.TOTL.ZS",
}


class WorldBankChina(Source):
    info = SourceInfo(
        id="worldbank_cn",
        title="World Bank 中国宏观经济交叉校验指标",
        publisher="The World Bank",
        homepage="https://data.worldbank.org/country/china",
        license="CC BY 4.0",
        description="世界银行公开 API 提供的中国 GDP（美元现价）、三次产业比重、研发占比与城镇化率国际口径参考。",
        used_for=["全国宏观交叉校验", "舆图志数据说明"],
    )

    def fetch(self, force: bool = False) -> None:
        for k, code in INDICATORS.items():
            url = f"https://api.worldbank.org/v2/country/CHN/indicator/{code}?format=json&per_page=8"
            self.download(url, f"{k}.json", force=force)

    def process(self) -> dict:
        out = {}
        for k in INDICATORS:
            arr = json.loads((self.raw_dir / f"{k}.json").read_text(encoding="utf-8"))
            rows = arr[1] if isinstance(arr, list) and len(arr) > 1 and arr[1] else []
            latest = next((r for r in rows if r.get("value") is not None), None)
            if latest:
                out[k] = {"year": int(latest["date"]), "value": float(latest["value"])}
        return {
            "vintage": "World Bank Open Data API",
            "_files": [f"{k}.json" for k in INDICATORS],
            "indicators": out,
        }
