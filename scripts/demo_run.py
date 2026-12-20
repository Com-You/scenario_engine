"""検証プロトタイプのデモ実行（CLI）。

使い方: python scripts/demo_run.py [--ticks 12] [--seed 42] [--include-solo]
シナリオを data/runs/ にJSONとMarkdownで保存し、要約を表示する。
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.world import WorldSimulator, part1_preset


def main() -> None:
    """デモを1回実行して保存する。"""
    parser = argparse.ArgumentParser(description="世界系シミュレーション検証デモ")
    parser.add_argument("--ticks", type=int, default=12)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--include-solo", action="store_true", help="単独行動ログを個別表示する（デバッグ用）"
    )
    args = parser.parse_args()

    sim = WorldSimulator(part1_preset(seed=args.seed))
    sim.run(args.ticks)
    json_path, md_path = sim.save_run("data/runs", include_solo=args.include_solo)
    names = {cid: c.name for cid, c in sim.characters.items()}
    print(f"保存: {json_path}")
    print(f"保存: {md_path}")
    print("--- 出来事（直近） ---")
    for ep in sim.episodes[-12:]:
        print(f"{ep.day_label} {ep.slot_label} @{ep.place}: {ep.summary}")
        for d in ep.dialogue:
            print(f"  {names.get(str(d.get('speaker', '')), '?')}: {d.get('text', '')}")


if __name__ == "__main__":
    main()
