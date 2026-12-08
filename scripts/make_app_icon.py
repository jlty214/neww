# -*- coding: utf-8 -*-
"""生成「镜相」App 图标：深炭底 + 镜筒圆环 + 一点朱红。"""
from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BG = (30, 28, 24)
CREAM = (244, 239, 229)
RED = (180, 71, 45)
S = 1024
SS = 4


def draw_icon(size: int) -> Image.Image:
    big = S * SS
    img = Image.new("RGB", (big, big), BG)
    d = ImageDraw.Draw(img)
    c = big // 2
    ring_r = int(big * 0.31)
    ring_w = int(big * 0.028)
    d.ellipse([c - ring_r, c - ring_r, c + ring_r, c + ring_r], outline=CREAM, width=ring_w)

    halo_r = int(big * 0.375)
    d.arc([c - halo_r, c - halo_r, c + halo_r, c + halo_r], start=205, end=305,
          fill=(70, 66, 58), width=int(big * 0.005))

    dot_r = int(big * 0.082)
    d.ellipse([c - dot_r, c - dot_r, c + dot_r, c + dot_r], fill=RED)

    line_w = int(big * 0.009)
    for angle in (45, 135, 225, 315):
        rad = math.radians(angle)
        x1 = c + math.cos(rad) * (ring_r + int(big * 0.03))
        y1 = c + math.sin(rad) * (ring_r + int(big * 0.03))
        x2 = c + math.cos(rad) * (ring_r + int(big * 0.062))
        y2 = c + math.sin(rad) * (ring_r + int(big * 0.062))
        d.line([x1, y1, x2, y2], fill=CREAM, width=line_w)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> int:
    icon_set = ROOT / "ios" / "PortraitNotes" / "Assets.xcassets" / "AppIcon.appiconset"
    icon_set.mkdir(parents=True, exist_ok=True)
    draw_icon(1024).save(icon_set / "icon-1024.png", optimize=True)

    assets = ROOT / "web" / "assets"
    assets.mkdir(parents=True, exist_ok=True)
    for size in (180, 192, 512):
        draw_icon(size).save(assets / f"icon-{size}.png", optimize=True)

    print("图标已生成")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
