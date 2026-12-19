"""Pure-Python RGBA industrial decal & panel texture generator (zero external dependencies)."""

import math
import bpy

# Crisp 5x7 industrial stencil pixel font
FONT_5X7 = {
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    "D": ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
    "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
    " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
}


def _fill_rect(buf, w, h, x0, y0, x1, y1, color):
    x0 = max(0, int(x0))
    y0 = max(0, int(y0))
    x1 = min(w, int(x1))
    y1 = min(h, int(y1))
    r, g, b, a = color
    for y in range(y0, y1):
        row = y * w * 4
        for x in range(x0, x1):
            i = row + x * 4
            buf[i] = r
            buf[i + 1] = g
            buf[i + 2] = b
            buf[i + 3] = a


def _draw_text(buf, w, h, text, x0, y0, scale, color):
    cx = x0
    for ch in text.upper():
        glyph = FONT_5X7.get(ch, FONT_5X7[" "])
        for gy, row_str in enumerate(glyph):
            for gx, bit in enumerate(row_str):
                if bit == "1":
                    # Flip Y so text reads upright on Blender UV (origin bottom-left)
                    py = y0 + (6 - gy) * scale
                    _fill_rect(buf, w, h, cx + gx * scale, py, cx + (gx + 1) * scale, py + scale, color)
        cx += 6 * scale


def make_decal_image(name, text, bg_rgba=(0.068, 0.095, 0.070, 1.0), fg_rgba=(0.86, 0.88, 0.84, 1.0),
                     stripe_rgba=None, w=256, h=128, text_scale=4, border=True):
    """Create a crisp stenciled industrial plate texture directly in Blender memory (packed)."""
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    buf = [0.0] * (w * h * 4)
    _fill_rect(buf, w, h, 0, 0, w, h, bg_rgba)

    # Subtle diagonal micro-scuffing / rivet borders
    if border:
        edge = (bg_rgba[0] * 0.55, bg_rgba[1] * 0.55, bg_rgba[2] * 0.55, 1.0)
        _fill_rect(buf, w, h, 4, 4, w - 4, 8, edge)
        _fill_rect(buf, w, h, 4, h - 8, w - 4, h - 4, edge)
        _fill_rect(buf, w, h, 4, 4, 8, h - 4, edge)
        _fill_rect(buf, w, h, w - 8, 4, w - 4, h - 4, edge)

    if stripe_rgba is not None:
        band_h = 18
        for y in range(10, 10 + band_h):
            for x in range(10, w - 10):
                if ((x + y) // 12) % 2 == 0:
                    i = (y * w + x) * 4
                    buf[i], buf[i + 1], buf[i + 2], buf[i + 3] = stripe_rgba
                else:
                    i = (y * w + x) * 4
                    buf[i], buf[i + 1], buf[i + 2], buf[i + 3] = (0.04, 0.04, 0.04, 1.0)

    tw = len(text) * 6 * text_scale
    tx = max(10, (w - tw) // 2)
    ty = (h - 7 * text_scale) // 2 + (8 if stripe_rgba else 0)
    _draw_text(buf, w, h, text, tx, ty, text_scale, fg_rgba)

    # Corner dark bolts
    bolt = (0.16, 0.17, 0.18, 1.0)
    for bx in (14, w - 20):
        for by in (14, h - 20):
            _fill_rect(buf, w, h, bx, by, bx + 6, by + 6, bolt)

    img.pixels.foreach_set(buf)
    img.pack()
    return img


def make_hazard_image(name="HazardTex", w=256, h=64):
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    buf = [0.0] * (w * h * 4)
    yellow = (0.88, 0.62, 0.10, 1.0)
    black = (0.035, 0.036, 0.040, 1.0)
    for y in range(h):
        for x in range(w):
            c = yellow if ((x + y) // 16) % 2 == 0 else black
            i = (y * w + x) * 4
            buf[i], buf[i + 1], buf[i + 2], buf[i + 3] = c
    img.pixels.foreach_set(buf)
    img.pack()
    return img


def make_bay_floor_image(name="TestBayFloorTex", w=512, h=512):
    """Subtle industrial robotics test-bay concrete tile grid with faint crosshairs."""
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    buf = [0.0] * (w * h * 4)
    base = (0.78, 0.79, 0.81, 1.0)
    seam = (0.58, 0.60, 0.63, 1.0)
    mark = (0.36, 0.38, 0.42, 1.0)
    for y in range(h):
        for x in range(w):
            # Subtle brushed tonal variation so motion reads vividly!
            n = 0.012 * math.sin(x * 0.06) * math.cos(y * 0.05) + 0.008 * math.sin((x + y) * 0.09)
            r, g, b, a = base[0] + n, base[1] + n, base[2] + n, 1.0
            # Tile border seam
            if x < 4 or y < 4 or x > w - 4 or y > h - 4:
                r, g, b, a = seam
            # Secondary quadrant hairlines
            elif abs(x - w // 2) <= 1 or abs(y - h // 2) <= 1:
                r, g, b, a = (0.69, 0.70, 0.73, 1.0)
            # Corner tactical crosshair ticks
            if ((x < 28 or x > w - 28) and abs(y - 28) <= 1) or ((y < 28 or y > h - 28) and abs(x - 28) <= 1):
                r, g, b, a = mark
            i = (y * w + x) * 4
            buf[i], buf[i + 1], buf[i + 2], buf[i + 3] = r, g, b, a
    img.pixels.foreach_set(buf)
    img.pack()
    return img
