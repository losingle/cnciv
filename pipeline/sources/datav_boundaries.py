"""Aliyun DataV GeoAtlas administrative boundaries: 34 provinces, ~370 cities, 2844+ counties + ten-dash line."""

from __future__ import annotations

import json
import re
from pathlib import Path

from ..core import fetch
from ..core.geo import geojson_lines, geojson_rings
from ..core.source import Source, SourceInfo

BASE = "https://geo.datav.aliyun.com/areas_v3/bound"


def _strip_empty(obj):
    return obj if obj else []


class DataVBoundaries(Source):
    info = SourceInfo(
        id="datav_boundaries",
        title="阿里云 DataV GeoAtlas 中国三级行政区划边界",
        publisher="阿里云 DataV / 国家基础地理信息中心标准底图口径",
        homepage="https://datav.aliyun.com/portal/school/atlas/area_selector",
        license="公开行政区划地理边界 JSON（仅作空间聚合与底图展示）",
        description="覆盖全国 34 个省级行政区（含港澳台）、360+ 地级行政区、2,844+ 县级行政区划（区/县/县级市/旗/自治县）"
        "以及南海诸岛十段线标准矢量边界。用于构建 25 km 六边形省/市/县三级空间索引、精确面积及国界/省界线。",
        used_for=["国界与十段线", "34 省级行政边界", "360+ 地级市边界", "2,844+ 区县级行政边界"],
    )

    def fetch(self, force: bool = False) -> None:
        p_nat = self.download(f"{BASE}/100000_full.json", "100000_full.json", force=force)
        nat = json.loads(p_nat.read_text(encoding="utf-8"))

        prov_items: list[tuple[str, str]] = []
        prov_adcodes: list[str] = []
        for feat in nat.get("features", []):
            props = feat.get("properties") or {}
            ad = str(props.get("adcode") or "")
            if not re.fullmatch(r"\d{6}", ad):
                continue
            prov_adcodes.append(ad)
            if props.get("childrenNum", 0) > 0:
                prov_items.append((f"{BASE}/{ad}_full.json", f"provinces/{ad}_full.json"))

        print(f"    downloading {len(prov_items)} provincial child boundary files...")
        prov_paths = fetch.download_many(self.id, prov_items, force=force, max_workers=10, allow_404=True)

        city_items: list[tuple[str, str]] = []
        for ad in prov_adcodes:
            p_path = prov_paths.get(f"provinces/{ad}_full.json")
            if not p_path or not p_path.exists():
                continue
            pdata = json.loads(p_path.read_text(encoding="utf-8"))
            for feat in pdata.get("features", []):
                cprops = feat.get("properties") or {}
                cad = str(cprops.get("adcode") or "")
                lvl = cprops.get("level", "")
                cnum = int(cprops.get("childrenNum") or 0)
                if re.fullmatch(r"\d{6}", cad) and lvl == "city" and cnum > 0:
                    city_items.append((f"{BASE}/{cad}_full.json", f"cities/{cad}_full.json"))

        print(f"    downloading {len(city_items)} prefecture-level county boundary files...")
        fetch.download_many(self.id, city_items, force=force, max_workers=12, allow_404=True)

    def process(self) -> dict:
        nat_path = self.raw_dir / "100000_full.json"
        nat = json.loads(nat_path.read_text(encoding="utf-8"))
        files = ["100000_full.json"]

        provinces = []
        cities = []
        counties = []
        ten_dash = []
        seen_counties: set[str] = set()
        seen_cities: set[str] = set()

        def _center(props: dict) -> list[float] | None:
            c = props.get("centroid") or props.get("center")
            if isinstance(c, list) and len(c) >= 2:
                return [round(float(c[0]), 5), round(float(c[1]), 5)]
            return None

        for feat in nat.get("features", []):
            props = feat.get("properties") or {}
            ad = str(props.get("adcode") or "")
            geom = feat.get("geometry")
            if ad == "100000_JD" or not re.fullmatch(r"\d{6}", ad):
                for ln in geojson_lines(geom, 4):
                    if len(ln) >= 2:
                        ten_dash.append(ln)
                for rg in geojson_rings(geom, 4):
                    if len(rg) >= 2:
                        ten_dash.append(rg)
                continue

            p_rings = geojson_rings(geom, 4)
            p_center = _center(props)
            p_name = props.get("name", "")
            provinces.append({
                "adcode": ad,
                "name": p_name,
                "center": p_center,
                "rings": p_rings,
            })

            p_file = self.raw_dir / f"provinces/{ad}_full.json"
            if not p_file.exists():
                # Taiwan (710000) or province without child file: keep provincial unit as city & county fallback
                if ad not in seen_cities:
                    seen_cities.add(ad)
                    cities.append({
                        "adcode": ad,
                        "name": p_name,
                        "prov_adcode": ad,
                        "center": p_center,
                        "is_municipality": False,
                    })
                if ad not in seen_counties:
                    seen_counties.add(ad)
                    counties.append({
                        "adcode": ad,
                        "name": p_name,
                        "prov_adcode": ad,
                        "city_adcode": ad,
                        "center": p_center,
                        "rings": p_rings,
                    })
                continue

            files.append(f"provinces/{ad}_full.json")
            pdata = json.loads(p_file.read_text(encoding="utf-8"))
            is_municipality_or_sar = ad in {"110000", "120000", "310000", "500000", "810000", "820000"}
            if is_municipality_or_sar and ad not in seen_cities:
                seen_cities.add(ad)
                cities.append({
                    "adcode": ad,
                    "name": p_name,
                    "prov_adcode": ad,
                    "center": p_center,
                    "is_municipality": True,
                })

            for cfeat in pdata.get("features", []):
                cprops = cfeat.get("properties") or {}
                cad = str(cprops.get("adcode") or "")
                cname = cprops.get("name", "")
                clvl = cprops.get("level", "")
                ccenter = _center(cprops)
                crings = geojson_rings(cfeat.get("geometry"), 4)
                if not re.fullmatch(r"\d{6}", cad):
                    continue

                if clvl == "district" or is_municipality_or_sar:
                    parent_city = ad if is_municipality_or_sar else cad
                    if not is_municipality_or_sar and cad not in seen_cities:
                        # Province-administered county-level city/county (e.g., Hainan, Jiyuan, Xiantao)
                        seen_cities.add(cad)
                        cities.append({
                            "adcode": cad,
                            "name": cname,
                            "prov_adcode": ad,
                            "center": ccenter,
                            "is_prov_county": True,
                        })
                    if cad not in seen_counties:
                        seen_counties.add(cad)
                        counties.append({
                            "adcode": cad,
                            "name": cname,
                            "prov_adcode": ad,
                            "city_adcode": parent_city,
                            "center": ccenter,
                            "rings": crings,
                        })
                    continue

                if cad not in seen_cities:
                    seen_cities.add(cad)
                    cities.append({
                        "adcode": cad,
                        "name": cname,
                        "prov_adcode": ad,
                        "center": ccenter,
                        "is_municipality": False,
                    })

                c_file = self.raw_dir / f"cities/{cad}_full.json"
                if c_file.exists():
                    files.append(f"cities/{cad}_full.json")
                    cdata = json.loads(c_file.read_text(encoding="utf-8"))
                    c_features = cdata.get("features", [])
                else:
                    c_features = []

                if not c_features:
                    # Prefecture without sub-districts in DataV (e.g., Zhongshan, Dongguan, Jiayuguan, Sansha)
                    if cad not in seen_counties:
                        seen_counties.add(cad)
                        counties.append({
                            "adcode": cad,
                            "name": cname,
                            "prov_adcode": ad,
                            "city_adcode": cad,
                            "center": ccenter,
                            "rings": crings,
                        })
                    continue

                for dfeat in c_features:
                    dprops = dfeat.get("properties") or {}
                    dad = str(dprops.get("adcode") or "")
                    dname = dprops.get("name", "")
                    if not re.fullmatch(r"\d{6}", dad) or dad in seen_counties:
                        continue
                    seen_counties.add(dad)
                    counties.append({
                        "adcode": dad,
                        "name": dname,
                        "prov_adcode": ad,
                        "city_adcode": cad,
                        "center": _center(dprops) or ccenter,
                        "rings": geojson_rings(dfeat.get("geometry"), 4),
                    })

        print(f"    parsed {len(provinces)} provinces, {len(cities)} cities, {len(counties)} counties, {len(ten_dash)} ten-dash segments")
        return {
            "vintage": "Aliyun DataV GeoAtlas v3 (全国标准三级区划)",
            "_files": files[:40] + (["..."] if len(files) > 40 else []),
            "provinces": provinces,
            "cities": cities,
            "counties": counties,
            "ten_dash": ten_dash,
        }
