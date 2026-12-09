#!/usr/bin/env python3
"""Rasterize the retained ground plan so the sheet can be inspected without an SVG viewer.

Reads  Exhibits/GroundNetwork/Results/GroundPlan.svg
Writes Exhibits/GroundNetwork/Images/GroundPlan.png

Pure standard library: the SVG produced by the validation host holds flat-coloured polygons only,
so a scanline fill plus a hand-rolled PNG encoder is enough. Run from the repository root.
"""

import re
import struct
import zlib

SOURCE = "Exhibits/GroundNetwork/Results/GroundPlan.svg"
TARGET = "Exhibits/GroundNetwork/Images/GroundPlan.png"
CANVAS = 1400
SCALE = 700 / 1400.0
BACKGROUND = (17, 18, 20)
JUNCTION_OUTLINE = (242, 193, 78)


def read_polygons(text):
    pattern = r'<polygon fill="(#[0-9a-f]{6})" points="([^"]+)"/>'
    polygons = []
    for match in re.finditer(pattern, text):
        colour = match.group(1)
        points = [tuple(map(float, pair.split(","))) for pair in match.group(2).split()]
        polygons.append((colour, points))
    return polygons


def read_rectangles(text):
    pattern = r'<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/>'
    return [tuple(float(match.group(index)) for index in range(1, 5)) for match in re.finditer(pattern, text)]


def fill_polygon(pixels, size, colour, points):
    top = max(0, int(min(point[1] for point in points)))
    bottom = min(size - 1, int(max(point[1] for point in points)))
    for row in range(top, bottom + 1):
        crossings = []
        for index in range(len(points)):
            first = points[index]
            second = points[(index + 1) % len(points)]
            if (first[1] <= row < second[1]) or (second[1] <= row < first[1]):
                crossings.append(first[0] + (row - first[1]) * (second[0] - first[0]) / (second[1] - first[1]))
        crossings.sort()
        for span in range(0, len(crossings) - 1, 2):
            start = max(0, int(crossings[span]))
            end = min(size - 1, int(crossings[span + 1]) + 1)
            for column in range(start, end + 1):
                pixels[row][column] = colour


def png_chunk(kind, payload):
    return (
        struct.pack(">I", len(payload))
        + kind
        + payload
        + struct.pack(">I", zlib.crc32(kind + payload) & 0xFFFFFFFF)
    )


def main():
    with open(SOURCE, "r", encoding="utf-8") as handle:
        text = handle.read()
    pixels = [[BACKGROUND] * CANVAS for _ in range(CANVAS)]
    for colour, points in read_polygons(text):
        rgb = (int(colour[1:3], 16), int(colour[3:5], 16), int(colour[5:7], 16))
        fill_polygon(pixels, CANVAS, rgb, [(x * SCALE, y * SCALE) for x, y in points])
    for x, y, width, height in read_rectangles(text):
        left, top = int(x * SCALE), int(y * SCALE)
        right, bottom = int((x + width) * SCALE), int((y + height) * SCALE)
        for row in range(max(0, top), min(CANVAS, bottom + 1)):
            for column in range(max(0, left), min(CANVAS, right + 1)):
                if column in (left, right) or row in (top, bottom):
                    pixels[row][column] = JUNCTION_OUTLINE
    scanlines = b"".join(b"\x00" + bytes(value for pixel in row for value in pixel) for row in pixels)
    header = struct.pack(">IIBBBBB", CANVAS, CANVAS, 8, 2, 0, 0, 0)
    with open(TARGET, "wb") as handle:
        handle.write(b"\x89PNG\r\n\x1a\n")
        handle.write(png_chunk(b"IHDR", header))
        handle.write(png_chunk(b"IDAT", zlib.compress(scanlines, 6)))
        handle.write(png_chunk(b"IEND", b""))
    print("wrote " + TARGET)


if __name__ == "__main__":
    main()
