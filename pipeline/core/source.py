"""Base class and metadata contract for data sources."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import fetch
from .paths import RAW


@dataclass(frozen=True)
class SourceInfo:
    id: str
    title: str
    publisher: str
    homepage: str
    license: str
    description: str
    used_for: list[str] = field(default_factory=list)


class Source:
    info: SourceInfo

    @property
    def id(self) -> str:
        return self.info.id

    @property
    def raw_dir(self) -> Path:
        return RAW / self.id

    def download(
        self,
        url: str,
        rel_path: str,
        *,
        force: bool = False,
        timeout: int = 120,
        headers: dict[str, str] | None = None,
        expect_binary: bool = False,
    ) -> Path:
        return fetch.download(
            self.id,
            url,
            rel_path,
            force=force,
            timeout=timeout,
            headers=headers,
            expect_binary=expect_binary,
        )

    def discard(self, rel_path: str) -> None:
        fetch.discard(self.id, rel_path)

    def fetch(self, force: bool = False) -> None:
        raise NotImplementedError

    def process(self) -> dict[str, Any]:
        raise NotImplementedError
