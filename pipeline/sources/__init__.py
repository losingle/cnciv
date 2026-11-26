"""Automatic discovery and registry of pipeline data sources."""

from __future__ import annotations

import importlib
import pkgutil

from ..core.source import Source, SourceInfo


def _discover() -> list[Source]:
    instances: list[Source] = []
    for mod_info in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
        if mod_info.name.startswith("_"):
            continue
        mod = importlib.import_module(f"{__name__}.{mod_info.name}")
        for obj in vars(mod).values():
            if (
                isinstance(obj, type)
                and issubclass(obj, Source)
                and obj is not Source
                and isinstance(getattr(obj, "info", None), SourceInfo)
            ):
                instances.append(obj())
    instances.sort(key=lambda s: s.id)
    return instances


SOURCES: list[Source] = _discover()
BY_ID: dict[str, Source] = {s.id: s for s in SOURCES}
