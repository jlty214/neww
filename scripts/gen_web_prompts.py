# -*- coding: utf-8 -*-
"""把 Python 侧的提示词导出成 web/prompts.js，供直连模式使用。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import body as B  # noqa: E402
import prompt as P  # noqa: E402

SENTINEL_W, SENTINEL_H = 987654, 987653


def main() -> int:
    full = P.build_user_prompt(SENTINEL_W, SENTINEL_H, "balanced")
    head = full[: full.index("【本次侧重点】")]
    tail = full[full.index("【最后提醒】") :]

    body_prompts = {}
    for mode in ("editorial", "intimate"):
        body_prompts[mode] = {
            "system": B.system_prompt(mode),
            "user": B.build_prompt(SENTINEL_W, SENTINEL_H, mode),
        }
    body_prompts["erotic"] = {
        "system": B.system_prompt("erotic"),
        "user": B.build_erotic_prompt(SENTINEL_W, SENTINEL_H, B.EROTIC_TARGET),
    }

    data = {
        "sentinel": [SENTINEL_W, SENTINEL_H],
        "settingsKey": "mirror.settings.v1",
        "analyze": {
            "system": P.SYSTEM_PROMPT,
            "schema": P.RESULT_SCHEMA,
            "focus": P.FOCUS_INSTRUCTIONS,
            "head": head,
            "tail": tail,
        },
        "body": body_prompts,
        "sections": {
            "editorial": list(B.BODY_SECTIONS),
            "intimate": list(B.INTIMATE_SECTIONS),
            "erotic": list(B.EROTIC_SECTIONS),
        },
        "targets": {
            "editorial": B.BODY_TARGET,
            "intimate": B.INTIMATE_TARGET,
            "erotic": B.EROTIC_TARGET,
            "plot": B.PLOT_TARGET,
        },
    }

    out = ROOT / "web" / "prompts.js"
    payload = json.dumps(data, ensure_ascii=False)
    out.write_text(
        "// 由 scripts/gen_web_prompts.py 生成，不要手改。\n"
        f"window.PORTRAIT_PROMPTS = {payload};\n",
        encoding="utf-8",
    )
    print(f"已生成 {out}（{len(payload)} 字符）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
