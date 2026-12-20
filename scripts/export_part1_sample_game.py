"""1部 日本一編 サンプルゲームのデータ JS を書き出す。

使い方: python scripts/export_part1_sample_game.py [--out <path>]
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.sample_game_export import export_part1_sample_game_data, to_js_module

DEFAULT_OUT = (
    Path(__file__).resolve().parents[1] / "sample_game" / "part1_japan1" / "src" / "game_data.js"
)


def main() -> None:
    """1部のデータをサンプルゲーム用 JS モジュールとして保存する。"""
    parser = argparse.ArgumentParser(description="サンプルゲームのデータ JS を書き出す")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    data = export_part1_sample_game_data()
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(to_js_module(data).encode("utf-8"))
    print(
        f"保存: {args.out}（場面 {len(data['scenes'])} 件 / Beat {len(data['story']['beats'])} 件）"
    )


if __name__ == "__main__":
    main()
