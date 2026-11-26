"""Automatic discovery and topological ordering of pipeline builders."""

from __future__ import annotations

import importlib
import pkgutil
from types import ModuleType


def _discover() -> dict[str, ModuleType]:
    mods: dict[str, ModuleType] = {}
    for mod_info in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
        if mod_info.name.startswith("_"):
            continue
        mod = importlib.import_module(f"{__name__}.{mod_info.name}")
        if callable(getattr(mod, "build", None)) and hasattr(mod, "PRODUCES"):
            mods[mod_info.name] = mod
    return mods


def _order(mods: dict[str, ModuleType]) -> list[str]:
    producer = {out: name for name, mod in mods.items() for out in mod.PRODUCES}
    deps = {
        name: {producer[r] for r in getattr(mod, "REQUIRES", []) if r in producer and producer[r] != name}
        for name, mod in mods.items()
    }
    ordered, seen, active = [], set(), set()

    def visit(n: str) -> None:
        if n in seen:
            return
        if n in active:
            raise RuntimeError(f"builder dependency cycle involving {n}")
        active.add(n)
        for d in sorted(deps[n]):
            visit(d)
        active.discard(n)
        seen.add(n)
        ordered.append(n)

    for n in sorted(mods, key=lambda x: (getattr(mods[x], "RUN_LAST", False), x)):
        visit(n)
    last = [n for n in ordered if getattr(mods[n], "RUN_LAST", False)]
    return [n for n in ordered if n not in last] + last


_MODS = _discover()
BUILDERS: dict[str, ModuleType] = {name: _MODS[name] for name in _order(_MODS)}
