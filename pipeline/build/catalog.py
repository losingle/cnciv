"""Catalog builder (RUN_LAST): generates sources.json with live SHA-256 manifests & model provenance."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from ..core.fetch import read_manifest
from ..core.paths import INTERIM, WEB_DATA
from ..core.store import write_web
from ..sources import SOURCES

RUN_LAST = True
REQUIRES = [
    "_provinces",
    "_cities",
    "_counties",
    "world.json",
    "lenses.json",
    "resources.json",
    "infrastructure.json",
    "wonders.json",
    "projects.json",
    "trade.json",
    "districts.json",
    "citizens.json",
]
PRODUCES = ["sources.json"]


def build() -> None:
    src_entries = []
    for s in SOURCES:
        info = s.info
        man = read_manifest(info.id)
        interim_p = INTERIM / f"{info.id}.json"
        vintage = None
        generated = None
        if interim_p.exists():
            meta = json.loads(interim_p.read_text(encoding="utf-8"))
            vintage = meta.get("vintage")
            generated = meta.get("generated")
        files_summary = [
            {
                "file": rel,
                "url": entry.get("url"),
                "bytes": entry.get("bytes"),
                "sha256": entry.get("sha256"),
                "retrieved": entry.get("retrieved"),
            }
            for rel, entry in sorted(man.items())[:12]
        ]
        src_entries.append({
            "id": info.id,
            "title": info.title,
            "publisher": info.publisher,
            "homepage": info.homepage,
            "license": info.license,
            "description": info.description,
            "used_for": info.used_for,
            "vintage": vintage,
            "processed_at": generated,
            "cached_files_count": len(man),
            "cached_bytes": sum(e.get("bytes", 0) for e in man.values()),
            "sample_files": files_summary,
        })

    artifacts = []
    for p in sorted(WEB_DATA.glob("*.json")):
        if p.name == "sources.json":
            continue
        artifacts.append({"file": p.name, "bytes": p.stat().st_size})

    payload = {
        "version": 1,
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "project": "青绿九州 · 中国文明交互舆图 (cnciv)",
        "sources_count": len(src_entries),
        "sources": src_entries,
        "outputs": artifacts,
        "methodology": [
            {
                "topic": "Albers 等积圆锥六边形网格",
                "detail": "采用中国标准 Albers 等积投影（双标准纬线 25°N / 47°N，中央经线 105°E），以 25 km 外接圆半径划分六边形单元格（每格约 1,623.8 km²）。",
            },
            {
                "topic": "区县级（2,844+）GDP 与人口守恒降尺度模型（标注 ≈）",
                "detail": "省级（34 单元）及 67 座主要城市直接采用 2024 年官方统计公报与《中国统计年鉴 2025》核定值；其余地级市与 2,844+ 县级行政区以 NASA VIIRS 夜间灯光辐射强度^1.15（65%）与 WorldPop 1km 人口（35%）加权分配省级余量，并经 RAS 双比例平衡确保所有子区县之和与上级省、市官方总量在 0.05 亿元以内严格守恒。",
            },
            {
                "topic": "数据诚实性与空值处理",
                "detail": "未发布或海洋/境外像元统一置为 null，不以 0 冒充未知；所有模型降尺度产值字段在界面统一前缀 ≈ 提示。",
            },
        ],
    }
    write_web("sources.json", payload)
    print(f"    cataloged {len(src_entries)} live/audited sources & {len(artifacts)} web datasets")
