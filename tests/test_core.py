"""Unit tests for pipeline.core (projection, hexgrid, coordinate transforms, raster decoders)."""

from __future__ import annotations

import math
import struct
import tempfile
import unittest
import zlib
from pathlib import Path

from pipeline.core.geo import AlbersChina, MapProjection, Shape, ShapeIndex, bd09_to_wgs84, clip_polyline, gcj02_to_wgs84
from pipeline.core.hexgrid import HexGrid, hex_lattice
from pipeline.core.raster import read_geotiff, read_png_rgba


def _make_test_png(path: Path, w: int, h: int, pixels: list[tuple[int, int, int, int]]) -> None:
    def chunk(ctype: bytes, body: bytes) -> bytes:
        crc = zlib.crc32(ctype + body) & 0xFFFFFFFF
        return struct.pack(">I", len(body)) + ctype + body + struct.pack(">I", crc)

    raw = bytearray()
    for y in range(h):
        raw.append(1 if y % 2 == 1 else 0)  # alternate filter 0 and Sub(1)
        row = bytearray()
        for x in range(w):
            r, g, b, a = pixels[y * w + x]
            row.extend((r, g, b, a))
        if y % 2 == 1:
            sub = bytearray(len(row))
            for i in range(len(row)):
                sub[i] = (row[i] - (row[i - 4] if i >= 4 else 0)) & 255
            raw.extend(sub)
        else:
            raw.extend(row)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw))) + chunk(b"IEND", b"")
    path.write_bytes(png)


def _make_test_geotiff(path: Path, w: int, h: int, vals: list[float], bigtiff: bool = False) -> None:
    pixel_bytes = struct.pack(f"<{w * h}f", *vals)
    comp = zlib.compress(pixel_bytes)
    scale = struct.pack("<3d", 0.01, 0.01, 0.0)
    tie = struct.pack("<6d", 0.0, 0.0, 0.0, 100.0, 40.0, 0.0)
    nodata = b"-9999\x00"

    if not bigtiff:
        # Header (8) + IFD (2 + 10*12 + 4 = 126) + extra data + compressed strip
        ifd_off = 8
        extra_off = ifd_off + 2 + 10 * 12 + 4
        scale_off = extra_off
        tie_off = scale_off + len(scale)
        nodata_off = tie_off + len(tie)
        strip_off = nodata_off + len(nodata)
        entries = [
            (256, 4, 1, w),
            (257, 4, 1, h),
            (258, 3, 1, 32),
            (259, 8, 1, 8),
            (273, 4, 1, strip_off),
            (277, 3, 1, 1),
            (278, 4, 1, h),
            (279, 4, 1, len(comp)),
            (339, 3, 1, 3),
            (33550, 12, 3, scale_off),
            (33922, 12, 6, tie_off),
            (42113, 2, len(nodata), nodata_off),
        ]
        entries.sort(key=lambda e: e[0])
        extra_off = ifd_off + 2 + len(entries) * 12 + 4
        scale_off = extra_off
        tie_off = scale_off + len(scale)
        nodata_off = tie_off + len(tie)
        strip_off = nodata_off + len(nodata)
        # patch offsets
        entries_patched = []
        for tag, typ, cnt, val in entries:
            if tag == 273:
                val = strip_off
            elif tag == 33550:
                val = scale_off
            elif tag == 33922:
                val = tie_off
            elif tag == 42113:
                val = nodata_off
            entries_patched.append(struct.pack("<HHII", tag, typ, cnt, val))
        buf = (
            b"II" + struct.pack("<HI", 42, ifd_off)
            + struct.pack("<H", len(entries_patched))
            + b"".join(entries_patched)
            + struct.pack("<I", 0)
            + scale + tie + nodata + comp
        )
        path.write_bytes(buf)
    else:
        ifd_off = 16
        n_tags = 12
        extra_off = ifd_off + 8 + n_tags * 20 + 8
        scale_off = extra_off
        tie_off = scale_off + len(scale)
        nodata_off = tie_off + len(tie)
        strip_off = nodata_off + len(nodata)
        entries = [
            (256, 4, 1, w),
            (257, 4, 1, h),
            (258, 3, 1, 32),
            (259, 8, 1, 8),
            (273, 16, 1, strip_off),
            (277, 3, 1, 1),
            (278, 4, 1, h),
            (279, 16, 1, len(comp)),
            (339, 3, 1, 3),
            (33550, 12, 3, scale_off),
            (33922, 12, 6, tie_off),
            (42113, 2, len(nodata), nodata_off),
        ]
        entries.sort(key=lambda e: e[0])
        packed = []
        for t, tp, c, v in entries:
            if t == 42113 and len(nodata) <= 8:
                inline = nodata.ljust(8, b"\x00")
                packed.append(struct.pack("<HHQ", t, tp, c) + inline)
            else:
                packed.append(struct.pack("<HHQQ", t, tp, c, v))
        buf = (
            b"II" + struct.pack("<HHHQ", 43, 8, 0, ifd_off)
            + struct.pack("<Q", len(packed))
            + b"".join(packed)
            + struct.pack("<Q", 0)
            + scale + tie + nodata + comp
        )
        path.write_bytes(buf)


class CoreTests(unittest.TestCase):
    def test_albers_roundtrip(self):
        proj = AlbersChina()
        for lon, lat in [(116.4074, 39.9042), (121.4737, 31.2304), (87.6168, 43.8256), (91.1172, 29.6469), (114.1694, 22.3193)]:
            x, y = proj(lon, lat)
            lon2, lat2 = proj.inverse(x, y)
            self.assertAlmostEqual(lon, lon2, places=6)
            self.assertAlmostEqual(lat, lat2, places=6)

    def test_map_projection_roundtrip(self):
        mp = MapProjection(min_x=-2500.0, max_y=2100.0, margin=200.0)
        x, y = mp(104.0668, 30.5728)
        lon, lat = mp.inverse(x, y)
        self.assertAlmostEqual(lon, 104.0668, places=6)
        self.assertAlmostEqual(lat, 30.5728, places=6)

    def test_bd09_to_wgs84(self):
        # Tiananmen in BD-09 is roughly (116.40387, 39.91489) -> WGS84 (~116.3913, 39.9073)
        lon, lat = bd09_to_wgs84(116.403874, 39.914889)
        self.assertTrue(116.385 < lon < 116.398)
        self.assertTrue(39.900 < lat < 39.912)
        glon, glat = gcj02_to_wgs84(116.3974, 39.9087)
        self.assertTrue(116.385 < glon < 116.395)

    def test_hexgrid(self):
        g = HexGrid(25.0, 140, 110)
        for col, row in [(0, 0), (1, 0), (0, 1), (45, 52), (139, 109)]:
            cx, cy = g.center(col, row)
            idx = g.cell_at(cx, cy)
            self.assertEqual(idx, g.index(col, row))
            self.assertEqual(g.cell_at(cx + 3.1, cy - 2.4), idx)
        self.assertEqual(len(g.neighbours(g.index(10, 10))), 6)
        self.assertTrue(len(hex_lattice(25.0, 2.0)) > 400)

    def test_shape_and_clip(self):
        outer = [(0, 0), (100, 0), (100, 100), (0, 100)]
        hole = [(20, 20), (40, 20), (40, 40), (20, 40)]
        s = Shape([outer, hole])
        self.assertTrue(s.contains(10, 10))
        self.assertFalse(s.contains(30, 30))
        self.assertAlmostEqual(s.area_km2(), 9600.0, places=3)
        idx = ShapeIndex([s], cell_km=50.0)
        self.assertEqual(idx.locate(10, 10), 0)
        self.assertEqual(idx.locate(30, 30), -1)
        clipped = clip_polyline([(-10, 50), (50, 50), (120, 50)], 100, 100)
        self.assertEqual(len(clipped), 1)
        self.assertEqual(clipped[0], [(0.0, 50.0), (50, 50), (100.0, 50.0)])

    def test_png_and_geotiff_decoders(self):
        with tempfile.TemporaryDirectory() as td:
            tdp = Path(td)
            png_path = tdp / "t.png"
            px = [(10, 20, 30, 255), (40, 50, 60, 255), (70, 80, 90, 255), (100, 110, 120, 255)]
            _make_test_png(png_path, 2, 2, px)
            w, h, rgba = read_png_rgba(png_path)
            self.assertEqual((w, h), (2, 2))
            self.assertEqual(list(rgba[:4]), [10, 20, 30, 255])
            self.assertEqual(list(rgba[12:16]), [100, 110, 120, 255])

            for bt in (False, True):
                tif_path = tdp / f"t_{bt}.tif"
                vals = [12.5, -9999.0, 3.25, 0.0]
                _make_test_geotiff(tif_path, 2, 2, vals, bigtiff=bt)
                r = read_geotiff(tif_path)
                self.assertEqual((r.width, r.height), (2, 2))
                self.assertAlmostEqual(r.sample(100.005, 39.995), 12.5, places=5)
                self.assertIsNone(r.sample(100.015, 39.995))
                self.assertAlmostEqual(r.sample(100.005, 39.985), 3.25, places=5)


if __name__ == "__main__":
    unittest.main()
