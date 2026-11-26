"""Dependency-free China Albers Equal-Area geometry, coordinate transforms & spatial indexing."""

from __future__ import annotations

import json
import math
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

R_EARTH_KM = 6371.0088

# China standard Albers Equal-Area Conic parameters: 25°N, 47°N, central 35°N / 105°E
CHINA_LAT1 = 25.0
CHINA_LAT2 = 47.0
CHINA_LAT0 = 35.0
CHINA_LON0 = 105.0


class AlbersChina:
    """Albers Equal-Area Conic projection tuned for China (coordinates in km)."""

    def __init__(self, lat1=CHINA_LAT1, lat2=CHINA_LAT2, lat0=CHINA_LAT0, lon0=CHINA_LON0):
        self.lat1, self.lat2, self.lat0, self.lon0_deg = lat1, lat2, lat0, lon0
        p1, p2, p0 = map(math.radians, (lat1, lat2, lat0))
        self.lon0 = math.radians(lon0)
        self.n = (math.sin(p1) + math.sin(p2)) / 2.0
        self.c = math.cos(p1) ** 2 + 2.0 * self.n * math.sin(p1)
        self.rho0 = R_EARTH_KM * math.sqrt(self.c - 2.0 * self.n * math.sin(p0)) / self.n

    def __call__(self, lon: float, lat: float) -> tuple[float, float]:
        val = max(1e-12, self.c - 2.0 * self.n * math.sin(math.radians(lat)))
        rho = R_EARTH_KM * math.sqrt(val) / self.n
        theta = self.n * (math.radians(lon) - self.lon0)
        return rho * math.sin(theta), self.rho0 - rho * math.cos(theta)

    def inverse(self, x: float, y: float) -> tuple[float, float]:
        dy = self.rho0 - y
        rho = math.hypot(x, dy)
        theta = math.atan2(x, dy)
        s = (self.c - (rho * self.n / R_EARTH_KM) ** 2) / (2.0 * self.n)
        s = max(-1.0, min(1.0, s))
        return math.degrees(self.lon0 + theta / self.n), math.degrees(math.asin(s))


@dataclass
class MapProjection:
    """(lon, lat) -> map km (origin top-left, y pointing down)."""

    min_x: float
    max_y: float
    margin: float
    lat1: float = CHINA_LAT1
    lat2: float = CHINA_LAT2
    lat0: float = CHINA_LAT0
    lon0: float = CHINA_LON0

    def __post_init__(self):
        self._albers = AlbersChina(self.lat1, self.lat2, self.lat0, self.lon0)

    def __call__(self, lon: float, lat: float) -> tuple[float, float]:
        x, y = self._albers(lon, lat)
        return x - self.min_x + self.margin, self.max_y - y + self.margin

    def inverse(self, x: float, y: float) -> tuple[float, float]:
        return self._albers.inverse(x + self.min_x - self.margin, self.max_y + self.margin - y)

    def to_dict(self) -> dict:
        return {
            "min_x": round(self.min_x, 4),
            "max_y": round(self.max_y, 4),
            "margin": self.margin,
            "lat1": self.lat1,
            "lat2": self.lat2,
            "lat0": self.lat0,
            "lon0": self.lon0,
        }

    @classmethod
    def from_dict(cls, d: dict) -> "MapProjection":
        return cls(
            min_x=float(d["min_x"]),
            max_y=float(d["max_y"]),
            margin=float(d["margin"]),
            lat1=float(d.get("lat1", CHINA_LAT1)),
            lat2=float(d.get("lat2", CHINA_LAT2)),
            lat0=float(d.get("lat0", CHINA_LAT0)),
            lon0=float(d.get("lon0", CHINA_LON0)),
        )


# --- Chinese coordinate transforms (BD-09 -> GCJ-02 -> WGS-84) ----------------------------------

_X_PI = math.pi * 3000.0 / 180.0
_GCJ_A = 6378245.0
_GCJ_EE = 0.00669342162296594323


def _out_of_china(lon: float, lat: float) -> bool:
    return not (72.004 <= lon <= 137.8347 and 0.8293 <= lat <= 55.8271)


def _transform_lat(x: float, y: float) -> float:
    ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
    ret += (20.0 * math.sin(y * math.pi) + 40.0 * math.sin(y / 3.0 * math.pi)) * 2.0 / 3.0
    ret += (160.0 * math.sin(y / 12.0 * math.pi) + 320.0 * math.sin(y * math.pi / 30.0)) * 2.0 / 3.0
    return ret


def _transform_lon(x: float, y: float) -> float:
    ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * math.sqrt(abs(x))
    ret += (20.0 * math.sin(6.0 * x * math.pi) + 20.0 * math.sin(2.0 * x * math.pi)) * 2.0 / 3.0
    ret += (20.0 * math.sin(x * math.pi) + 40.0 * math.sin(x / 3.0 * math.pi)) * 2.0 / 3.0
    ret += (150.0 * math.sin(x / 12.0 * math.pi) + 300.0 * math.sin(x / 30.0 * math.pi)) * 2.0 / 3.0
    return ret


def gcj02_to_wgs84(lon: float, lat: float) -> tuple[float, float]:
    if _out_of_china(lon, lat):
        return lon, lat
    dlat = _transform_lat(lon - 105.0, lat - 35.0)
    dlon = _transform_lon(lon - 105.0, lat - 35.0)
    radlat = math.radians(lat)
    magic = 1.0 - _GCJ_EE * math.sin(radlat) ** 2
    sqrtmagic = math.sqrt(magic)
    dlat = (dlat * 180.0) / ((_GCJ_A * (1.0 - _GCJ_EE)) / (magic * sqrtmagic) * math.pi)
    dlon = (dlon * 180.0) / (_GCJ_A / sqrtmagic * math.cos(radlat) * math.pi)
    return lon - dlon, lat - dlat


def bd09_to_gcj02(bd_lon: float, bd_lat: float) -> tuple[float, float]:
    x = bd_lon - 0.0065
    y = bd_lat - 0.006
    z = math.hypot(x, y) - 0.00002 * math.sin(y * _X_PI)
    theta = math.atan2(y, x) - 0.000003 * math.cos(x * _X_PI)
    return z * math.cos(theta), z * math.sin(theta)


def bd09_to_wgs84(bd_lon: float, bd_lat: float) -> tuple[float, float]:
    return gcj02_to_wgs84(*bd09_to_gcj02(bd_lon, bd_lat))


# --- Polygon geometry & spatial index -----------------------------------------------------------


def ring_signed_area(ring: list[tuple[float, float]]) -> float:
    """Signed area via shoelace formula (in coordinate^2 units)."""
    n = len(ring)
    if n < 3:
        return 0.0
    s = 0.0
    j = n - 1
    for i in range(n):
        s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
        j = i
    return 0.5 * s


def ring_contains(ring: list[tuple[float, float]], x: float, y: float) -> bool:
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


class Shape:
    """(Multi)polygon as a list of projected rings; even-odd winding handles holes/enclaves."""

    def __init__(self, rings: Iterable[list[tuple[float, float]]]):
        self.rings = [r for r in rings if len(r) >= 3]
        if self.rings:
            xs = [p[0] for r in self.rings for p in r]
            ys = [p[1] for r in self.rings for p in r]
            self.bbox = (min(xs), min(ys), max(xs), max(ys))
        else:
            self.bbox = (0.0, 0.0, 0.0, 0.0)

    def contains(self, x: float, y: float) -> bool:
        x0, y0, x1, y1 = self.bbox
        if x < x0 or x > x1 or y < y0 or y > y1:
            return False
        inside = False
        for r in self.rings:
            if ring_contains(r, x, y):
                inside = not inside
        return inside

    def area_km2(self) -> float:
        """Approximate area in km² using even-odd signed areas (outer CW/CCW minus holes)."""
        if not self.rings:
            return 0.0
        # Sort rings largest-abs-area first; check nesting parity so holes subtract cleanly.
        areas = sorted([(abs(ring_signed_area(r)), r) for r in self.rings], key=lambda t: -t[0])
        total = 0.0
        for idx, (a, r) in enumerate(areas):
            px, py = r[0]
            depth = 0
            for j in range(idx):
                if ring_contains(areas[j][1], px, py):
                    depth += 1
            total += a if depth % 2 == 0 else -a
        return max(0.0, total)


class ShapeIndex:
    """100 km grid-bucket spatial index for fast point-in-polygon lookup."""

    def __init__(self, shapes: list[Shape], cell_km: float = 100.0):
        self.shapes = shapes
        self.cell = cell_km
        self.buckets: dict[tuple[int, int], list[int]] = defaultdict(list)
        for k, s in enumerate(shapes):
            if not s.rings:
                continue
            x0, y0, x1, y1 = s.bbox
            for gx in range(int(math.floor(x0 / cell_km)), int(math.floor(x1 / cell_km)) + 1):
                for gy in range(int(math.floor(y0 / cell_km)), int(math.floor(y1 / cell_km)) + 1):
                    self.buckets[(gx, gy)].append(k)

    def locate(self, x: float, y: float) -> int:
        gx = int(math.floor(x / self.cell))
        gy = int(math.floor(y / self.cell))
        for k in self.buckets.get((gx, gy), ()):
            if self.shapes[k].contains(x, y):
                return k
        return -1

    def locate_all(self, x: float, y: float) -> list[int]:
        gx = int(math.floor(x / self.cell))
        gy = int(math.floor(y / self.cell))
        return [k for k in self.buckets.get((gx, gy), ()) if self.shapes[k].contains(x, y)]


# --- Line clipping & simplification -------------------------------------------------------------


def clip_segment(p: tuple[float, float], q: tuple[float, float], w: float, h: float):
    (x0, y0), (x1, y1) = p, q
    dx, dy = x1 - x0, y1 - y0
    t0, t1 = 0.0, 1.0
    for pk, qk in ((-dx, x0), (dx, w - x0), (-dy, y0), (dy, h - y0)):
        if pk == 0.0:
            if qk < 0.0:
                return None
            continue
        t = qk / pk
        if pk < 0.0:
            t0 = max(t0, t)
        else:
            t1 = min(t1, t)
        if t0 > t1:
            return None
    return (x0 + t0 * dx, y0 + t0 * dy), (x0 + t1 * dx, y0 + t1 * dy)


def clip_polyline(pts: list[tuple[float, float]], w: float, h: float) -> list[list[tuple[float, float]]]:
    pieces, cur = [], []
    for p, q in zip(pts, pts[1:]):
        seg = clip_segment(p, q, w, h)
        if seg is None:
            if len(cur) >= 2:
                pieces.append(cur)
            cur = []
            continue
        a, b = seg
        if cur and math.dist(cur[-1], a) < 1e-9:
            cur.append(b)
        else:
            if len(cur) >= 2:
                pieces.append(cur)
            cur = [a, b]
        if b != q:
            pieces.append(cur)
            cur = []
    if len(cur) >= 2:
        pieces.append(cur)
    return pieces


def simplify_polyline(points: list[tuple[float, float]], min_km: float) -> list[tuple[float, float]]:
    if len(points) <= 2:
        return list(points)
    out = [points[0]]
    for p in points[1:-1]:
        if math.dist(p, out[-1]) >= min_km:
            out.append(p)
    out.append(points[-1])
    return out


# --- GeoJSON helpers ----------------------------------------------------------------------------


def geojson_rings(geom: dict | None, ndigits: int = 5) -> list[list[tuple[float, float]]]:
    if not geom:
        return []
    t, c = geom.get("type"), geom.get("coordinates") or []
    polys = [c] if t == "Polygon" else c if t == "MultiPolygon" else []
    return [[(round(float(pt[0]), ndigits), round(float(pt[1]), ndigits)) for pt in ring] for poly in polys for ring in poly]


def geojson_lines(geom: dict | None, ndigits: int = 5) -> list[list[tuple[float, float]]]:
    if not geom:
        return []
    t, c = geom.get("type"), geom.get("coordinates") or []
    lines = [c] if t == "LineString" else c if t == "MultiLineString" else []
    return [[(round(float(pt[0]), ndigits), round(float(pt[1]), ndigits)) for pt in line] for line in lines]


def load_geojson(path: Path) -> list[dict]:
    return json.loads(Path(path).read_text(encoding="utf-8")).get("features", [])


def bbox_intersects(points: Iterable[tuple[float, float]], bbox: tuple[float, float, float, float]) -> bool:
    x0, y0, x1, y1 = bbox
    return any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in points)
