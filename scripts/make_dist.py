# -*- coding: utf-8 -*-
"""把 iOS 源码 + 网页 + 工作流打成一个可上传的 zip。"""
from __future__ import annotations

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
OUT = DIST / "镜相-iOS-源码包.zip"

INCLUDE = ["ios", "web", "scripts", ".github", "README.md", "如何打包IPA.md",
           "LICENSE", "打包IPA.bat", ".gitignore", "prompt.py", "body.py"]
SKIP_NAMES = {"config.json", ".git", "dist", "out", "__pycache__", "node_modules"}
SKIP_DIRS = {ROOT / "ios" / "PortraitNotes" / "web"}


def main() -> int:
    DIST.mkdir(exist_ok=True)
    if OUT.exists():
        OUT.unlink()
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as zf:
        for entry in INCLUDE:
            path = ROOT / entry
            if not path.exists():
                continue
            files = [path] if path.is_file() else [p for p in path.rglob("*") if p.is_file()]
            for file in files:
                rel = file.relative_to(ROOT)
                if any(part in SKIP_NAMES for part in rel.parts):
                    continue
                if any(parent in SKIP_DIRS for parent in file.parents):
                    continue
                zf.write(file, rel.as_posix())
    print(f"已打包 {OUT}（{OUT.stat().st_size/1024:.0f} KB）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
