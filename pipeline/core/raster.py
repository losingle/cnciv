"""Pure Python stdlib raster & spreadsheet decoders: PNG, GeoTIFF (LZW/Deflate/Uncompressed), XLSX."""

from __future__ import annotations

import math
import struct
import xml.etree.ElementTree as ET
import zipfile
import zlib
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

# ---------------------------------------------------------------------------
# Pure stdlib PNG reader
# ---------------------------------------------------------------------------


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def read_png_rgba(path: Path) -> tuple[int, int, bytes]:
    """Decode any non-interlaced 8-bit PNG into (width, height, rgba_bytes)."""
    data = Path(path).read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError(f"{path}: not a valid PNG")
    pos = 8
    width = height = bit_depth = color_type = interlace = 0
    palette: list[tuple[int, int, int, int]] = []
    trns: bytes = b""
    idat = bytearray()

    while pos < len(data):
        length, ctype = struct.unpack(">I4s", data[pos : pos + 8])
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            width, height, bit_depth, color_type, _comp, _filt, interlace = struct.unpack(">IIBBBBB", chunk)
        elif ctype == b"PLTE":
            palette = [(chunk[i], chunk[i + 1], chunk[i + 2], 255) for i in range(0, len(chunk), 3)]
        elif ctype == b"tRNS":
            trns = chunk
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break

    if interlace != 0:
        raise NotImplementedError(f"{path}: interlaced PNG not supported")
    if bit_depth != 8:
        raise NotImplementedError(f"{path}: bit depth {bit_depth} not supported (expected 8)")

    if trns and color_type == 3 and palette:
        for idx, alpha in enumerate(trns):
            if idx < len(palette):
                r, g, b, _ = palette[idx]
                palette[idx] = (r, g, b, alpha)

    bpp_map = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}
    if color_type not in bpp_map:
        raise NotImplementedError(f"{path}: color type {color_type} not supported")
    bpp = bpp_map[color_type]
    stride = width * bpp
    raw = zlib.decompress(bytes(idat))

    out = bytearray(width * height * 4)
    prev = bytearray(stride)
    idx_in = 0
    for y in range(height):
        ftype = raw[idx_in]
        idx_in += 1
        row = bytearray(raw[idx_in : idx_in + stride])
        idx_in += stride
        if ftype == 1:
            for x in range(bpp, stride):
                row[x] = (row[x] + row[x - bpp]) & 255
        elif ftype == 2:
            for x in range(stride):
                row[x] = (row[x] + prev[x]) & 255
        elif ftype == 3:
            for x in range(stride):
                a = row[x - bpp] if x >= bpp else 0
                row[x] = (row[x] + ((a + prev[x]) >> 1)) & 255
        elif ftype == 4:
            for x in range(stride):
                a = row[x - bpp] if x >= bpp else 0
                b = prev[x]
                c = prev[x - bpp] if x >= bpp else 0
                row[x] = (row[x] + _paeth(a, b, c)) & 255
        elif ftype != 0:
            raise ValueError(f"{path}: unknown PNG filter {ftype} at row {y}")
        prev = row

        base_out = y * width * 4
        if color_type == 6:
            out[base_out : base_out + stride] = row
        elif color_type == 2:
            for x in range(width):
                s = x * 3
                d = base_out + x * 4
                out[d] = row[s]
                out[d + 1] = row[s + 1]
                out[d + 2] = row[s + 2]
                out[d + 3] = 255
        elif color_type == 3:
            for x in range(width):
                r, g, b, a = palette[row[x]]
                d = base_out + x * 4
                out[d] = r
                out[d + 1] = g
                out[d + 2] = b
                out[d + 3] = a
        elif color_type == 0:
            for x in range(width):
                v = row[x]
                d = base_out + x * 4
                out[d] = out[d + 1] = out[d + 2] = v
                out[d + 3] = 255
        elif color_type == 4:
            for x in range(width):
                s = x * 2
                v, a = row[s], row[s + 1]
                d = base_out + x * 4
                out[d] = out[d + 1] = out[d + 2] = v
                out[d + 3] = a

    return width, height, bytes(out)


# ---------------------------------------------------------------------------
# Pure stdlib GeoTIFF reader (Uncompressed / LZW / Deflate + Predictors 1/2/3)
# ---------------------------------------------------------------------------


def _tiff_lzw_decompress(data: bytes) -> bytes:
    """Decompress TIFF-style MSB-first LZW stream (Clear=256, EOI=257, early-change=1)."""
    if not data:
        return b""
    out = bytearray()
    bit_pos = 0
    total_bits = len(data) * 8

    def read_code(width: int) -> int:
        nonlocal bit_pos
        if bit_pos + width > total_bits:
            return 257
        byte_idx = bit_pos >> 3
        bit_off = bit_pos & 7
        # Read 3 bytes safely for up to 12-bit code
        b0 = data[byte_idx]
        b1 = data[byte_idx + 1] if byte_idx + 1 < len(data) else 0
        b2 = data[byte_idx + 2] if byte_idx + 2 < len(data) else 0
        val = (b0 << 16) | (b1 << 8) | b2
        shift = 24 - bit_off - width
        bit_pos += width
        return (val >> shift) & ((1 << width) - 1)

    table: list[bytes] = [bytes([i]) for i in range(256)] + [b"", b""]
    code_size = 9
    prev_entry = b""

    while True:
        code = read_code(code_size)
        if code == 257:
            break
        if code == 256:
            table = [bytes([i]) for i in range(256)] + [b"", b""]
            code_size = 9
            code = read_code(code_size)
            if code == 257:
                break
            entry = table[code]
            out.extend(entry)
            prev_entry = entry
            continue
        if code < len(table):
            entry = table[code]
        elif code == len(table):
            entry = prev_entry + prev_entry[:1]
        else:
            raise ValueError(f"TIFF LZW corrupt code {code} >= {len(table)}")
        out.extend(entry)
        table.append(prev_entry + entry[:1])
        prev_entry = entry
        n = len(table)
        if n == 511:
            code_size = 10
        elif n == 1023:
            code_size = 11
        elif n == 2047:
            code_size = 12

    return bytes(out)


def _unpredict_horizontal(buf: bytearray, row_width: int, rows: int, bps_bytes: int) -> None:
    stride = row_width * bps_bytes
    for r in range(rows):
        base = r * stride
        if bps_bytes == 1:
            for i in range(base + 1, base + stride):
                buf[i] = (buf[i] + buf[i - 1]) & 255
        elif bps_bytes == 2:
            for i in range(base + 2, base + stride, 2):
                v = (int.from_bytes(buf[i : i + 2], "little") + int.from_bytes(buf[i - 2 : i], "little")) & 0xFFFF
                buf[i : i + 2] = v.to_bytes(2, "little")
        elif bps_bytes == 4:
            for i in range(base + 4, base + stride, 4):
                v = (int.from_bytes(buf[i : i + 4], "little") + int.from_bytes(buf[i - 4 : i], "little")) & 0xFFFFFFFF
                buf[i : i + 4] = v.to_bytes(4, "little")


def _unpredict_float(buf: bytes, row_width: int, rows: int, bps_bytes: int, endian: str) -> bytes:
    """Undo TIFF Predictor=3 (floating-point byte-plane horizontal differencing)."""
    out = bytearray(len(buf))
    row_bytes = row_width * bps_bytes
    for r in range(rows):
        src = bytearray(buf[r * row_bytes : (r + 1) * row_bytes])
        for i in range(1, row_bytes):
            src[i] = (src[i] + src[i - 1]) & 255
        dst_base = r * row_bytes
        if endian == "<":
            # TIFF Predictor=3 stores bytes big-endian across planes (MSB first)
            for p in range(row_width):
                for b in range(bps_bytes):
                    out[dst_base + p * bps_bytes + (bps_bytes - 1 - b)] = src[b * row_width + p]
        else:
            for p in range(row_width):
                for b in range(bps_bytes):
                    out[dst_base + p * bps_bytes + b] = src[b * row_width + p]
    return bytes(out)


@dataclass
class GeoRaster:
    width: int
    height: int
    lon0: float
    lat0: float
    dlon: float
    dlat: float  # negative when north-up
    nodata: float | None
    values: memoryview
    fmt: str  # struct code without endian, e.g. 'f', 'd', 'B', 'H', 'i'
    endian: str

    def sample(self, lon: float, lat: float) -> float | None:
        col = int(math.floor((lon - self.lon0) / self.dlon))
        row = int(math.floor((lat - self.lat0) / self.dlat))
        if not (0 <= col < self.width and 0 <= row < self.height):
            return None
        v = self.values[row * self.width + col]
        if self.nodata is not None:
            if math.isnan(self.nodata):
                if math.isnan(v):
                    return None
            elif abs(v - self.nodata) <= 1e-6 * max(1.0, abs(self.nodata)):
                return None
        if isinstance(v, float) and not math.isfinite(v):
            return None
        return float(v)


def read_geotiff(path: Path) -> GeoRaster:
    """Decode single-band Classic TIFF (magic 42) or BigTIFF (magic 43), striped or tiled."""
    data = Path(path).read_bytes()
    if data[:2] == b"II":
        endian = "<"
    elif data[:2] == b"MM":
        endian = ">"
    else:
        raise ValueError(f"{path}: invalid TIFF byte order {data[:2]!r}")

    magic = struct.unpack(endian + "H", data[2:4])[0]
    type_sizes = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8, 17: 8, 18: 8}
    type_codes = {1: "B", 3: "H", 4: "I", 6: "b", 8: "h", 9: "i", 11: "f", 12: "d", 16: "Q", 17: "q", 18: "Q"}

    tags: dict[int, tuple] = {}
    if magic == 42:
        ifd_off = struct.unpack(endian + "I", data[4:8])[0]
        n_entries = struct.unpack(endian + "H", data[ifd_off : ifd_off + 2])[0]
        for i in range(n_entries):
            pos = ifd_off + 2 + i * 12
            tag, typ, cnt, raw_val_off = struct.unpack(endian + "HHII", data[pos : pos + 12])
            tsize = type_sizes.get(typ, 1) * cnt
            raw_bytes = data[pos + 8 : pos + 12] if tsize <= 4 else data[raw_val_off : raw_val_off + tsize]
            if typ == 2:
                tags[tag] = raw_bytes[:cnt].rstrip(b"\x00").decode("ascii", "replace")
            elif typ in type_codes:
                tags[tag] = struct.unpack(endian + f"{cnt}{type_codes[typ]}", raw_bytes[:tsize])
            else:
                tags[tag] = raw_bytes
    elif magic == 43:
        offset_size, _zero, ifd_off = struct.unpack(endian + "HHQ", data[4:16])
        if offset_size != 8:
            raise ValueError(f"{path}: unsupported BigTIFF offset size {offset_size}")
        n_entries = struct.unpack(endian + "Q", data[ifd_off : ifd_off + 8])[0]
        for i in range(n_entries):
            pos = ifd_off + 8 + i * 20
            tag, typ, cnt, raw_val_off = struct.unpack(endian + "HHQQ", data[pos : pos + 20])
            tsize = type_sizes.get(typ, 1) * cnt
            raw_bytes = data[pos + 12 : pos + 20] if tsize <= 8 else data[raw_val_off : raw_val_off + tsize]
            if typ == 2:
                tags[tag] = raw_bytes[:cnt].rstrip(b"\x00").decode("ascii", "replace")
            elif typ in type_codes:
                tags[tag] = struct.unpack(endian + f"{cnt}{type_codes[typ]}", raw_bytes[:tsize])
            else:
                tags[tag] = raw_bytes
    else:
        raise ValueError(f"{path}: non-standard TIFF magic {magic}")

    def one(tag: int, default=None):
        v = tags.get(tag)
        if v is None:
            return default
        return v[0] if isinstance(v, tuple) else v

    width = int(one(256))
    height = int(one(257))
    bps = int(one(258, 8))
    compression = int(one(259, 1))
    spp = int(one(277, 1))
    if spp != 1:
        raise NotImplementedError(f"{path}: multi-band TIFF ({spp} samples) not supported")
    predictor = int(one(317, 1))
    sample_fmt = int(one(339, 1))  # 1=uint, 2=int, 3=float

    nodata_str = tags.get(42113)
    nodata = None
    if isinstance(nodata_str, str) and nodata_str.strip():
        try:
            nodata = float(nodata_str.strip())
        except ValueError:
            nodata = None

    pixel_scale = tags.get(33550)
    tiepoints = tags.get(33922)
    if not pixel_scale or not tiepoints:
        raise ValueError(f"{path}: missing GeoTIFF ModelPixelScale/ModelTiepoint tags")
    dlon = float(pixel_scale[0])
    dlat = -float(pixel_scale[1])
    lon0 = float(tiepoints[3]) - float(tiepoints[0]) * dlon
    lat0 = float(tiepoints[4]) - float(tiepoints[1]) * dlat

    fmt_map = {
        (1, 8): "B", (1, 16): "H", (1, 32): "I",
        (2, 8): "b", (2, 16): "h", (2, 32): "i",
        (3, 32): "f", (3, 64): "d",
    }
    fmt = fmt_map.get((sample_fmt, bps))
    if not fmt:
        raise NotImplementedError(f"{path}: unsupported SampleFormat={sample_fmt}, BitsPerSample={bps}")
    bps_bytes = bps // 8

    def decompress_block(raw_block: bytes, block_w: int, block_h: int) -> bytes:
        if compression == 1:
            dec = raw_block
        elif compression in (8, 32946):
            dec = zlib.decompress(raw_block)
        elif compression == 5:
            dec = _tiff_lzw_decompress(raw_block)
        else:
            raise NotImplementedError(f"{path}: unsupported TIFF compression {compression}")
        need = block_w * block_h * bps_bytes
        dec = dec[:need]
        if predictor == 2:
            ba = bytearray(dec)
            _unpredict_horizontal(ba, block_w, block_h, bps_bytes)
            return bytes(ba)
        if predictor == 3:
            return _unpredict_float(dec, block_w, block_h, bps_bytes, endian)
        return dec

    raster_bytes = bytearray(width * height * bps_bytes)
    if 322 in tags and 324 in tags:  # Tiled TIFF
        tw = int(one(322))
        th = int(one(323))
        offsets = tags[324]
        counts = tags[325]
        tiles_x = math.ceil(width / tw)
        tiles_y = math.ceil(height / th)
        for ty in range(tiles_y):
            for tx in range(tiles_x):
                ti = ty * tiles_x + tx
                off, cnt = offsets[ti], counts[ti]
                if cnt == 0:
                    continue
                block = decompress_block(data[off : off + cnt], tw, th)
                copy_w = min(tw, width - tx * tw)
                copy_h = min(th, height - ty * th)
                for r in range(copy_h):
                    src_off = r * tw * bps_bytes
                    dst_off = ((ty * th + r) * width + tx * tw) * bps_bytes
                    raster_bytes[dst_off : dst_off + copy_w * bps_bytes] = block[src_off : src_off + copy_w * bps_bytes]
    else:  # Striped TIFF
        rps = int(one(278, height))
        offsets = tags[273]
        counts = tags[279]
        row_cursor = 0
        for off, cnt in zip(offsets, counts):
            rows_here = min(rps, height - row_cursor)
            block = decompress_block(data[off : off + cnt], width, rows_here)
            dst_off = row_cursor * width * bps_bytes
            raster_bytes[dst_off : dst_off + len(block)] = block
            row_cursor += rows_here

    mv = memoryview(raster_bytes).cast(fmt)
    if (endian == ">" and struct.pack("@H", 1) == struct.pack("<H", 1)) or (
        endian == "<" and struct.pack("@H", 1) == struct.pack(">H", 1)
    ):
        # Byte-swap fallback if file endian != host endian
        arr = struct.unpack(endian + f"{width * height}{fmt}", raster_bytes)
        mv = memoryview(bytearray(struct.pack("@" + f"{width * height}{fmt}", *arr))).cast(fmt)

    return GeoRaster(width, height, lon0, lat0, dlon, dlat, nodata, mv, fmt, endian)


# ---------------------------------------------------------------------------
# Streaming XLSX reader (zero openpyxl)
# ---------------------------------------------------------------------------

_XLSX_M = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
_XLSX_R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
_PKG_REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"


def _col_letters(ref: str) -> str:
    out = []
    for ch in ref:
        if "A" <= ch <= "Z":
            out.append(ch)
        else:
            break
    return "".join(out)


def xlsx_rows(path: Path, sheet: str | None = None) -> Iterator[dict[str, str]]:
    with zipfile.ZipFile(path) as z:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(_XLSX_M + "si"):
                shared.append("".join(t.text or "" for t in si.iter(_XLSX_M + "t")))
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        sheets = wb.find(_XLSX_M + "sheets")
        el = sheets[0] if sheet is None else next((s for s in sheets if s.get("name") == sheet), None)
        if el is None:
            raise KeyError(f"sheet {sheet!r} not found in {path}")
        rid = el.get(_XLSX_R + "id")
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        target = next(r.get("Target") for r in rels.iter(_PKG_REL + "Relationship") if r.get("Id") == rid)
        sh_path = target.lstrip("/") if target.startswith("/xl/") else "xl/" + target
        with z.open(sh_path) as f:
            for _, row_el in ET.iterparse(f):
                if row_el.tag != _XLSX_M + "row":
                    continue
                row: dict[str, str] = {}
                for c in row_el.iter(_XLSX_M + "c"):
                    v = c.find(_XLSX_M + "v")
                    t = c.get("t")
                    if t == "s" and v is not None:
                        val = shared[int(v.text)]
                    elif t == "inlineStr":
                        val = "".join(x.text or "" for x in c.iter(_XLSX_M + "t"))
                    else:
                        val = v.text if v is not None else ""
                    row[_col_letters(c.get("r", "A"))] = (val or "").strip()
                yield row
                row_el.clear()


def xlsx_records(path: Path, header_cell: str, sheet: str | None = None) -> Iterator[dict[str, str]]:
    header = None
    for row in xlsx_rows(path, sheet):
        if header is None and header_cell in row.values():
            header = row
        elif header is not None:
            yield {name: row.get(col, "") for col, name in header.items() if name}
