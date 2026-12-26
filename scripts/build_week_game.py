"""1週間の物語、進行の部品、画面を、1つの HTML にまとめる。

使い方: python scripts/build_week_game.py [--check]

3Dの試合（sample_game/week/battle/dist/battle.html）は、先に同じフォルダの build.mjs で作る。
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "sample_game" / "week"
OUTPUT = GAME / "dist" / "week.html"
SOURCES = {
    "/*STYLE*/": GAME / "src" / "style.css",
    "/*SCENARIO_RUNTIME*/": ROOT / "runtime" / "scenario_runtime.js",
    "/*STORY_RUNTIME*/": ROOT / "runtime" / "story_runtime.js",
    "/*ART*/": GAME / "src" / "art.js",
    "/*STAGE*/": GAME / "src" / "stage.js",
    "/*SOUND*/": GAME / "src" / "sound.js",
    "/*DUEL*/": GAME / "src" / "duel.js",
    "/*BATTLE*/": GAME / "src" / "battle.js",
    "/*GAME*/": GAME / "src" / "game.js",
}


def _embed(value: object) -> str:
    """HTML に埋め込める JSON にする。</script> で途切れないように < を置き換える。"""
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def build() -> str:
    """HTML 全体を文字列で返す。"""
    data = {
        "story": json.loads(
            (ROOT / "data" / "stories" / "part1_week.json").read_text(encoding="utf-8")
        ),
        "plays": json.loads((GAME / "plays.json").read_text(encoding="utf-8"))["plays"],
    }
    battle = (GAME / "battle" / "dist" / "battle.html").read_text(encoding="utf-8")
    parts = {
        "/*STORY*/": f"window.WEEK_DATA={_embed(data)};",
        "/*BATTLE_PAGE*/": _embed(battle),
    }
    for marker, path in SOURCES.items():
        content = path.read_text(encoding="utf-8")
        if "</script" in content or "</style" in content:
            raise ValueError(f"{path.name} に閉じタグがあり、HTML が途切れます")
        parts[marker] = content
    html = (GAME / "src" / "index.html").read_text(encoding="utf-8")
    for marker, content in parts.items():
        if html.count(marker) != 1:
            raise ValueError(f"{marker} が1か所にありません")
        html = html.replace(marker, content)
    return html


def main() -> None:
    """書き出す。``--check`` では、書き出し済みの内容が最新かだけを確かめる。"""
    html = build()
    if "--check" in sys.argv[1:]:
        if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != html:
            sys.exit("dist が古くなっています。scripts/build_week_game.py を実行してください")
        return
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(html, encoding="utf-8", newline="\n")
    print(f"{OUTPUT.relative_to(ROOT)}: {len(html.encode('utf-8')) // 1024} KiB")


if __name__ == "__main__":
    main()
