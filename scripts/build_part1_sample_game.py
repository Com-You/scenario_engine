"""1部 日本一編 サンプルゲームを単一HTMLへビルドする。

使い方: python scripts/build_part1_sample_game.py [--out <path>]
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.sample_game_export import build_single_html

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "sample_game" / "part1_japan1"
DEFAULT_OUT = SOURCE_DIR / "dist" / "part1_japan1.html"


def main() -> None:
    """開発用ソースをインライン化して単一HTMLとして保存する。"""
    parser = argparse.ArgumentParser(description="サンプルゲームを単一HTMLへビルドする")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    html = build_single_html(SOURCE_DIR, output=args.out)
    print(f"保存: {args.out}（{len(html.encode('utf-8'))} バイト）")


if __name__ == "__main__":
    main()
