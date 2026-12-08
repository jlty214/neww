# -*- coding: utf-8 -*-
"""把网页资源转成纯 ASCII，绕开 WKWebView 本地文件用 GBK 解码导致的乱码。

HTML -> 数字实体（&#x4E2D;）
JS   -> \\uXXXX
CSS  -> \\XXXXXX

源目录 web/ 不动，只转 ios/PortraitNotes/web 里的副本。
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "web"
DST = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "ios" / "PortraitNotes" / "web"


def escape_html(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if code < 128:
            out.append(ch)
        elif code == 0xFEFF:
            continue
        else:
            out.append(f"&#x{code:X};")
    return "".join(out)


def escape_js(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if code < 128:
            out.append(ch)
        elif code == 0xFEFF:
            continue
        elif code <= 0xFFFF:
            out.append(f"\\u{code:04X}")
        else:
            v = code - 0x10000
            hi = 0xD800 + (v >> 10)
            lo = 0xDC00 + (v & 0x3FF)
            out.append(f"\\u{hi:04X}\\u{lo:04X}")
    return "".join(out)


def escape_css(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if code < 128:
            out.append(ch)
        elif code == 0xFEFF:
            continue
        else:
            out.append(f"\\{code:06X}")
    return "".join(out)


ESCAPERS = {
    ".html": escape_html,
    ".js": escape_js,
    ".css": escape_css,
    ".webmanifest": escape_js,
}


def main() -> int:
    if not SRC.is_dir():
        print(f"找不到源目录 {SRC}")
        return 1
    DST.mkdir(parents=True, exist_ok=True)
    converted = 0
    for src in SRC.rglob("*"):
        if not src.is_file():
            continue
        rel = src.relative_to(SRC)
        dst = DST / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        suffix = src.suffix.lower()
        if suffix in ESCAPERS:
            text = src.read_text(encoding="utf-8")
            escaped = ESCAPERS[suffix](text)
            dst.write_text(escaped, encoding="ascii")
            converted += 1
        else:
            dst.write_bytes(src.read_bytes())
    print(f"已转义 {converted} 个文本文件 -> {DST}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
