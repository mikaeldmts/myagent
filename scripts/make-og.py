#!/usr/bin/env python3
"""Rasteriza public/og.png (1200×630) com a JetBrains Mono do próprio repo.

Não baixa nada: lê o woff já instalado em node_modules/@fontsource e desenha
com Pillow. Rode na raiz: python3 scripts/make-og.py
"""

import io
import struct
import zlib
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONT_DIR = ROOT / "node_modules" / "@fontsource" / "jetbrains-mono" / "files"
OUT = ROOT / "public" / "og.png"

W, H = 1200, 630
BLACK = (0, 0, 0, 255)
INK = (242, 242, 242, 255)
EMERALD = (52, 211, 153, 255)
MUTED = (143, 143, 143, 255)


def woff_to_sfnt(data: bytes) -> bytes:
    if data[:4] != b"wOFF":
        raise SystemExit("fonte não está em woff")
    flavor, _length, num_tables = struct.unpack(">IIH", data[4:14])
    tables = []
    pos = 44
    for _ in range(num_tables):
        tag, offset, comp, orig, checksum = struct.unpack(">IIIII", data[pos : pos + 20])
        raw = data[offset : offset + comp]
        plain = zlib.decompress(raw) if comp != orig else raw
        if len(plain) != orig:
            raise SystemExit(f"tabela {tag!r} descomprimiu com tamanho inesperado")
        tables.append((tag, checksum, plain))
        pos += 20
    tables.sort(key=lambda item: item[0])

    search = 1
    entry = 0
    while search * 2 <= num_tables:
        search *= 2
        entry += 1
    search *= 16
    offset = 12 + 16 * num_tables
    records = b""
    blobs = b""
    for tag, checksum, plain in tables:
        padded = plain + b"\0" * ((4 - len(plain) % 4) % 4)
        records += struct.pack(">IIII", tag, checksum, offset, len(plain))
        blobs += padded
        offset += len(padded)
    header = struct.pack(">IHHHH", flavor, num_tables, search, entry, num_tables * 16 - search)
    return header + records + blobs


def font(weight: int, size: int) -> ImageFont.FreeTypeFont:
    woff = FONT_DIR / f"jetbrains-mono-latin-{weight}-normal.woff"
    return ImageFont.truetype(io.BytesIO(woff_to_sfnt(woff.read_bytes())), size)


def tracked_width(face, text: str, tracking: float) -> float:
    widths = [face.getlength(ch) for ch in text]
    return sum(widths) + tracking * max(0, len(text) - 1)


def draw_tracked(draw, xy, text, face, fill, tracking: float) -> None:
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=face, fill=fill)
        x += face.getlength(ch) + tracking


def main() -> None:
    mark = font(600, 78)
    sub = font(400, 24)

    image = Image.new("RGBA", (W, H), BLACK)
    draw = ImageDraw.Draw(image)

    dollar, word = "$", "LEAK"
    gap = 28
    track = 10
    mark_w = mark.getlength(dollar) + gap + tracked_width(mark, word, track)
    ascent, descent = mark.getmetrics()
    sub_ascent, sub_descent = sub.getmetrics()
    block_h = (ascent + descent) + 28 + 2 + 24 + sub_ascent + sub_descent
    top = (H - block_h) / 2

    x = (W - mark_w) / 2
    y = top
    draw.text((x, y), dollar, font=mark, fill=EMERALD)
    draw_tracked(draw, (x + mark.getlength(dollar) + gap, y), word, mark, INK, track)

    line_w = 168
    line_y = y + ascent + descent + 28
    line_x = (W - line_w) / 2
    draw.rectangle((line_x, line_y, line_x + line_w, line_y + 2), fill=EMERALD)

    caption = "agente pessoal e social do Mikael"
    cap_track = 1.4
    cap_w = tracked_width(sub, caption, cap_track)
    draw_tracked(draw, ((W - cap_w) / 2, line_y + 24), caption, sub, MUTED, cap_track)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    image.convert("RGB").save(OUT, "PNG", optimize=True)
    print(f"{OUT} {OUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
