#!/usr/bin/env python3
"""Generate anti-aliased PNG icons matching icon.svg (stdlib-only PNG encoder)."""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def clamp(v: float, lo: float = 0.0, hi: float = 1.0) -> float:
    return lo if v < lo else (hi if v > hi else v)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_rgb(c1: tuple[float, float, float], c2: tuple[float, float, float], t: float) -> tuple[float, float, float]:
    t = clamp(t)
    return (lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t))


def dist_to_segment(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    vx, vy = x2 - x1, y2 - y1
    wx, wy = px - x1, py - y1
    seg_len2 = vx * vx + vy * vy
    if seg_len2 <= 1e-9:
        return math.hypot(px - x1, py - y1)
    t = clamp((wx * vx + wy * vy) / seg_len2)
    cx, cy = x1 + t * vx, y1 + t * vy
    return math.hypot(px - cx, py - cy)


def rounded_rect_sdf(px: float, py: float, half: float, radius: float) -> float:
    qx = abs(px) - (half - radius)
    qy = abs(py) - (half - radius)
    dx = max(qx, 0.0)
    dy = max(qy, 0.0)
    return math.hypot(dx, dy) + min(max(qx, qy), 0.0) - radius


def gold_color(u: float, v: float) -> tuple[float, float, float]:
    # Matches SVG linearGradient (0%,0%) -> (100%,100%)
    t = clamp((u + v) * 0.5)
    c0 = (253.0, 230.0, 138.0)  # #FDE68A
    c1 = (212.0, 175.0, 55.0)   # #D4AF37
    c2 = (146.0, 64.0, 14.0)    # #92400E
    if t < 0.5:
        return lerp_rgb(c0, c1, t * 2.0)
    return lerp_rgb(c1, c2, (t - 0.5) * 2.0)


def bg_color(u: float, v: float) -> tuple[float, float, float]:
    # Matches SVG radialGradient cx=50% cy=45% r=55%
    r = math.hypot(u - 0.5, v - 0.45) / 0.55
    return lerp_rgb((217.0, 78.0, 52.0), (140.0, 35.0, 24.0), clamp(r))


TRIANGLES = [
    ((256.0, 88.0), (402.0, 340.0), (110.0, 340.0)),
    ((256.0, 424.0), (402.0, 172.0), (110.0, 172.0)),
    ((256.0, 122.0), (372.0, 322.0), (140.0, 322.0)),
    ((256.0, 390.0), (372.0, 190.0), (140.0, 190.0)),
]


def sample_icon(x_norm: float, y_norm: float, rounded: bool, inner_scale: float) -> tuple[float, float, float, float]:
    # Map normalized [0,1] canvas coordinates into 512x512 SVG viewBox
    u = x_norm
    v = y_norm
    bg_r, bg_g, bg_b = bg_color(u, v)

    if rounded:
        sx = x_norm * 512.0 - 256.0
        sy = y_norm * 512.0 - 256.0
        sdf = rounded_rect_sdf(sx, sy, 256.0, 112.0)
        bg_alpha = clamp(0.5 - sdf)
        if bg_alpha <= 0.0:
            return (0.0, 0.0, 0.0, 0.0)
    else:
        bg_alpha = 1.0

    # Scale Sri Chakra around center (256, 256)
    cx = 256.0 + (x_norm * 512.0 - 256.0) / inner_scale
    cy = 256.0 + (y_norm * 512.0 - 256.0) / inner_scale

    gold_alpha = 0.0
    r_center = math.hypot(cx - 256.0, cy - 256.0)

    # Outer solid ring r=204, stroke-width=6, opacity=0.85
    d_outer = abs(r_center - 204.0) - 3.0
    gold_alpha = max(gold_alpha, 0.85 * clamp(0.5 - d_outer))

    # Inner dashed ring r=184, stroke-width=2, dash 8/8, opacity=0.70
    d_inner = abs(r_center - 184.0) - 1.0
    if d_inner < 1.5:
        angle = math.atan2(cy - 256.0, cx - 256.0)
        if angle < 0:
            angle += 2.0 * math.pi
        arc = angle * 184.0
        dash_pos = arc % 16.0
        dash_mask = clamp(min(dash_pos, 8.0 - dash_pos) + 0.5)
        gold_alpha = max(gold_alpha, 0.70 * dash_mask * clamp(0.5 - d_inner))

    # Four interlocking triangles, stroke-width=4, opacity=0.90
    d_tri = 999.0
    for p1, p2, p3 in TRIANGLES:
        d_tri = min(
            d_tri,
            dist_to_segment(cx, cy, p1[0], p1[1], p2[0], p2[1]),
            dist_to_segment(cx, cy, p2[0], p2[1], p3[0], p3[1]),
            dist_to_segment(cx, cy, p3[0], p3[1], p1[0], p1[1]),
        )
    gold_alpha = max(gold_alpha, 0.90 * clamp(0.5 - (d_tri - 2.0)))

    # Central bindu circle r=16
    d_bindu = r_center - 16.0
    gold_alpha = max(gold_alpha, clamp(0.5 - d_bindu))

    gr, gg, gb = gold_color(cx / 512.0, cy / 512.0)
    out_r = lerp(bg_r, gr, gold_alpha)
    out_g = lerp(bg_g, gg, gold_alpha)
    out_b = lerp(bg_b, gb, gold_alpha)
    return (out_r, out_g, out_b, bg_alpha)


def write_png(path: Path, size: int, rounded: bool, inner_scale: float) -> None:
    rows = bytearray()
    # 2x2 supersampling per pixel for clean anti-aliased edges
    offsets = (0.25, 0.75)
    for y in range(size):
        rows.append(0)  # PNG filter type None
        for x in range(size):
            ar = ag = ab = aa = 0.0
            for oy in offsets:
                for ox in offsets:
                    r, g, b, a = sample_icon((x + ox) / size, (y + oy) / size, rounded, inner_scale)
                    ar += r * a
                    ag += g * a
                    ab += b * a
                    aa += a
            aa /= 4.0
            if aa > 1e-5:
                pr = int(clamp(ar / (4.0 * aa), 0.0, 255.0) + 0.5)
                pg = int(clamp(ag / (4.0 * aa), 0.0, 255.0) + 0.5)
                pb = int(clamp(ab / (4.0 * aa), 0.0, 255.0) + 0.5)
                pa = int(clamp(aa * 255.0, 0.0, 255.0) + 0.5)
            else:
                pr = pg = pb = pa = 0
            rows.extend((pr, pg, pb, pa))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(rows), level=9)
    png_bytes = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png_bytes)


def main() -> None:
    targets = [
        (ROOT / "icon-192.png", 192, True, 1.0),
        (ROOT / "icon-512.png", 512, True, 1.0),
        (ROOT / "icon-maskable-512.png", 512, False, 0.80),
        (ROOT / "apple-touch-icon.png", 180, False, 0.90),
    ]
    for path, size, rounded, scale in targets:
        write_png(path, size, rounded, scale)
        print(f"Generated {path.name} ({size}x{size}, {path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
