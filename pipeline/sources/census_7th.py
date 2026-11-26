"""7th National Population Census (2020) provincial tables."""

from __future__ import annotations

import csv
import re
import urllib.parse

from ..core.source import Source, SourceInfo

BASE = "https://raw.githubusercontent.com/SSURRUS/population-census/main/data"
FILES = {
    "pop": "各地区人口.csv",
    "age": "各地区人口年龄构成.csv",
    "sex": "各地区性别构成.csv",
    "edu": "各地区每10万人口中拥有的各类受教育程度人数.csv",
    "schooling": "各地区15岁及以上人口平均受教育年限.csv",
}


def _clean_name(s: str) -> str:
    s = re.sub(r"\[\d+\]", "", s or "")
    return re.sub(r"\s+", "", s).strip()


def _num(s: str) -> float | None:
    s = (s or "").replace(",", "").replace("\xa0", "").strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


class Census7th(Source):
    info = SourceInfo(
        id="census_7th",
        title="第七次全国人口普查分省汇总数据 (2020)",
        publisher="国家统计局《第七次全国人口普查公报》/ 开源 CSV 汇编",
        homepage="https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/indexch.htm",
        license="Public government statistics",
        description="七普分省人口总量、0–14/15–59/60+/65+ 岁年龄构成、性别比、每十万人口受教育程度与平均受教育年限。",
        used_for=["老龄化率滤镜", "高等教育比例滤镜", "城邑志市民结构", "户部/国子监内阁分析"],
    )

    def fetch(self, force: bool = False) -> None:
        for key, fn in FILES.items():
            url = f"{BASE}/{urllib.parse.quote(fn)}"
            self.download(url, f"{key}.csv", force=force)

    def process(self) -> dict:
        def read_rows(fn: str) -> list[list[str]]:
            raw = (self.raw_dir / fn).read_bytes()
            for enc in ("utf-8-sig", "utf-8", "gb18030"):
                try:
                    txt = raw.decode(enc)
                    break
                except UnicodeDecodeError:
                    continue
            return list(csv.reader(txt.splitlines()))

        provinces: dict[str, dict] = {}

        def rec(name: str) -> dict:
            return provinces.setdefault(name, {})

        # 1. Population
        for row in read_rows("pop.csv"):
            if len(row) < 2:
                continue
            nm = _clean_name(row[0])
            val = _num(row[1])
            if nm and val and val > 100_000 and "地区" not in nm:
                rec(nm)["pop_2020"] = int(val)

        # 2. Age structure (0-14, 15-59, 60+, 65+)
        for row in read_rows("age.csv"):
            if len(row) < 5:
                continue
            nm = _clean_name(row[0])
            a0, a15, a60, a65 = map(_num, row[1:5])
            if nm and a0 is not None and a65 is not None and a0 + a60 < 100:
                rec(nm).update({
                    "age_0_14": round(a0 / 100.0, 4),
                    "age_15_59": round(a15 / 100.0, 4) if a15 is not None else None,
                    "age_60_plus": round(a60 / 100.0, 4) if a60 is not None else None,
                    "age_65_plus": round(a65 / 100.0, 4),
                })

        # 3. Sex ratio
        for row in read_rows("sex.csv"):
            if len(row) < 4:
                continue
            nm = _clean_name(row[0])
            sr = _num(row[3])
            if nm and sr is not None and 80 < sr < 130:
                rec(nm)["sex_ratio"] = sr

        # 4. Education per 100k (college, high_school, middle_school, primary)
        for row in read_rows("edu.csv"):
            if len(row) < 5:
                continue
            nm = _clean_name(row[0])
            col, hs, ms, ps = map(_num, row[1:5])
            if nm and col is not None and col > 1000:
                rec(nm).update({
                    "college_per_100k": int(round(col)),
                    "high_school_per_100k": int(round(hs)) if hs is not None else None,
                    "middle_school_per_100k": int(round(ms)) if ms is not None else None,
                    "primary_per_100k": int(round(ps)) if ps is not None else None,
                })

        # 5. Average schooling years
        for row in read_rows("schooling.csv"):
            if len(row) < 2:
                continue
            nm = _clean_name(row[0])
            yr20 = _num(row[1])
            if nm and yr20 is not None and 3.0 < yr20 < 16.0:
                rec(nm)["avg_schooling_years"] = yr20

        return {
            "vintage": "第七次全国人口普查公报 (2020)",
            "_files": [f"{k}.csv" for k in FILES],
            "provinces": provinces,
        }
