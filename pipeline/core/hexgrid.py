"""Pointy-top odd-r hexagonal grid in map km (mirrored identically by web/js/hex.js)."""

from __future__ import annotations

import math
from dataclasses import dataclass

SQRT3 = math.sqrt(3.0)

# Neighbour offsets in E, SE, SW, W, NW, NE order (y down)
_NEIGHBOURS = (
    ((1, 0), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1)),  # even row
    ((1, 0), (1, 1), (0, 1), (-1, 0), (0, -1), (1, -1)),   # odd row
)


@dataclass(frozen=True)
class HexGrid:
    radius: float
    cols: int
    rows: int

    @classmethod
    def covering(cls, width: float, height: float, radius: float) -> "HexGrid":
        return cls(radius, math.ceil(width / (SQRT3 * radius)) + 1, math.ceil(height / (1.5 * radius)) + 1)

    @classmethod
    def from_dict(cls, d: dict) -> "HexGrid":
        return cls(radius=float(d["radius"]), cols=int(d["cols"]), rows=int(d["rows"]))

    @property
    def size(self) -> int:
        return self.cols * self.rows

    @property
    def cell_area_km2(self) -> float:
        return 1.5 * SQRT3 * self.radius * self.radius

    def index(self, col: int, row: int) -> int:
        return row * self.cols + col

    def col_row(self, index: int) -> tuple[int, int]:
        return index % self.cols, index // self.cols

    def center(self, col: int, row: int) -> tuple[float, float]:
        return SQRT3 * self.radius * (col + 0.5 * (row & 1)), 1.5 * self.radius * row

    def center_idx(self, index: int) -> tuple[float, float]:
        return self.center(*self.col_row(index))

    def cell_at(self, x: float, y: float) -> int:
        """Index of hex containing (x, y), or -1 if outside grid."""
        q = (SQRT3 / 3.0 * x - y / 3.0) / self.radius
        r = (2.0 / 3.0 * y) / self.radius
        cx, cz = q, r
        cy = -cx - cz
        # floor(v + 0.5) matches JS Math.round
        rx, ry, rz = math.floor(cx + 0.5), math.floor(cy + 0.5), math.floor(cz + 0.5)
        dx, dy, dz = abs(rx - cx), abs(ry - cy), abs(rz - cz)
        if dx > dy and dx > dz:
            rx = -ry - rz
        elif dy <= dz:
            rz = -rx - ry
        row = rz
        col = rx + (row - (row & 1)) // 2
        if 0 <= col < self.cols and 0 <= row < self.rows:
            return self.index(col, row)
        return -1

    def neighbours(self, index: int) -> list[int]:
        col, row = self.col_row(index)
        out = []
        for dc, dr in _NEIGHBOURS[row & 1]:
            c, r = col + dc, row + dr
            if 0 <= c < self.cols and 0 <= r < self.rows:
                out.append(self.index(c, r))
        return out

    def ring_search(self, start: int, max_rings: int = 8):
        """Yield (ring, cell) starting at `start` (ring 0) outward."""
        if not (0 <= start < self.size):
            return
        seen = {start}
        frontier = [start]
        yield 0, start
        for ring in range(1, max_rings + 1):
            nxt = []
            for c in frontier:
                for n in self.neighbours(c):
                    if n not in seen:
                        seen.add(n)
                        nxt.append(n)
                        yield ring, n
            if not nxt:
                break
            frontier = nxt

    def to_dict(self) -> dict:
        return {"radius": self.radius, "cols": self.cols, "rows": self.rows}


def hex_lattice(radius: float, step: float) -> list[tuple[float, float]]:
    """Offsets of a regular square lattice with spacing `step` inside a pointy-top hex."""
    half_w = SQRT3 / 2.0 * radius
    n = int(radius // step) + 1
    out = []
    for iy in range(-n, n + 1):
        for ix in range(-n, n + 1):
            x, y = (ix + 0.5) * step, (iy + 0.5) * step
            if abs(x) <= half_w and abs(y) <= radius - abs(x) / SQRT3:
                out.append((x, y))
    return out
