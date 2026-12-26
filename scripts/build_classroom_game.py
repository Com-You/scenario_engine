"""候補集・ゲーム中の部品・画面を、1つの HTML にまとめる。

使い方: python scripts/build_classroom_game.py [--check]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "sample_game" / "classroom"
OUTPUT = GAME / "dist" / "classroom.html"


def build() -> str:
    """HTML 全体を文字列で返す。"""
    library = json.loads((GAME / "library.json").read_text(encoding="utf-8"))
    # </script> で HTML が途切れないように、JSON 内の < を Unicode エスケープにする
    embedded = json.dumps(library, ensure_ascii=False, separators=(",", ":")).replace(
        "<", "\\u003c"
    )
    parts = {
        "/*LIBRARY*/": embedded,
        "/*RUNTIME*/": (ROOT / "runtime" / "scenario_runtime.js").read_text(encoding="utf-8"),
        "/*APP*/": (GAME / "src" / "app.js").read_text(encoding="utf-8"),
    }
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
            sys.exit("dist が古くなっています。scripts/build_classroom_game.py を実行してください")
        return
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(html, encoding="utf-8", newline="\n")
    print(f"{OUTPUT.relative_to(ROOT)}: {len(html.encode('utf-8')) // 1024} KiB")


if __name__ == "__main__":
    main()
