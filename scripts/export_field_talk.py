"""ゲーム基盤の field talk データを TS モジュールとして書き出す。

使い方: python scripts/export_field_talk.py [--out <path>]
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.game_export import export_part1_game_data, to_ts_module
from scenario_engine.world import part1_preset
from scenario_engine.world.sim import load_templates

DEFAULT_OUT = (
    Path(__file__).resolve().parents[1]
    / "鉄屑の逃走経路-cdd13539-d350-43fe-acdf-ba59e421877b (1)"
    / "src"
    / "field_talk_data.ts"
)


def main() -> None:
    """1部の会話データを TS 定数として保存する。"""
    parser = argparse.ArgumentParser(description="field talk データを TS へ書き出す")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    data = export_part1_game_data(part1_preset(seed=0), load_templates())
    args.out.write_text(to_ts_module(data, name="FIELD_TALK_DATA"), encoding="utf-8")
    print(f"保存: {args.out}（場面 {len(data['fieldTalk']['scenes'])} 件）")


if __name__ == "__main__":
    main()
