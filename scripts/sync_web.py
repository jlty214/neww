# -*- coding: utf-8 -*-
"""把 web/ 复制进 iOS 工程目录，供 Xcode 打包进 App bundle。"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "web"
DST = ROOT / "ios" / "PortraitNotes" / "web"


def main() -> int:
    if not SRC.is_dir():
        print(f"找不到网页目录：{SRC}")
        return 1
    if DST.exists():
        shutil.rmtree(DST)
    shutil.copytree(SRC, DST)
    count = sum(1 for _ in DST.rglob("*") if _.is_file())
    print(f"已同步 {count} 个文件到 {DST}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
