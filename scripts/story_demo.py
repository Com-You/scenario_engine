"""ストーリービート層のデモ（共通シーン→日常→特別シーン→エンディング）。

使い方: python scripts/story_demo.py [--pack <path>] [--seed 42]
        python scripts/story_demo.py --dump-pack <path>

放課後のミステリ部を舞台に、内蔵 pack（4 Beat）を ``WorldSimulator`` へ統合して
8 step 実行し、design で固定された kind 列
``[fixed, なし, なし, special, なし, なし, fixed, ending]`` を内部で表明する。

``--pack`` は期待シナリオ（kind 列・回数・ticks）と一致する pack の差し替え専用。
``--dump-pack`` は内蔵 pack を JSON として指定パスへ書き出すだけで、デモは実行しない
（AC-13 テストが正常な外部 pack の成功経路を表明するための材料を用意する）。

成功時は最終行に固定出力を表示して exit 0、失敗時はエラーメッセージを出して exit 1。
"""

import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.story import BeatPack, StoryError, StoryRunner, load_beat_pack
from scenario_engine.world import AxisDef, CharacterDef, WorldSimulator
from scenario_engine.world.sim import WorldSettings

BEAT_KINDS = ("fixed", "special", "ending")
# 以下は design（docs/design/story-layer.md のテスト方針）で固定された期待値。
# 実装の出力を写して定数を作らない（定数ミラー禁止）。
EXPECTED_KINDS: tuple[str | None, ...] = (
    "fixed",
    None,
    None,
    "special",
    None,
    None,
    "fixed",
    "ending",
)
EXPECTED_COUNTS = {"fixed": 2, "special": 1, "ending": 1}
EXPECTED_TICKS = 8
EXPECTED_LINE = "DEMO OK: fixed=2 special=1 ending=1 ticks=8"

BUILTIN_PACK_DATA: dict = {
    "beats": [
        {
            "id": "opening",
            "kind": "fixed",
            "when": {"min_tick": 0},
            "participants": ["player", "mika"],
            "once": True,
            "priority": 10,
            "lines": [
                {"speaker": "narrator", "text": "放課後のミステリ部。今日も部室に4人が集まった。"},
                {"speaker": "mika", "text": "「今日の議題は、先週の失踪事件についてよ」"},
            ],
            "sets_flags": ["case_started"],
        },
        {
            "id": "clue_found",
            "kind": "special",
            "when": {"min_tick": 3, "flags_all": ["case_started"]},
            "participants": ["player", "ren"],
            "once": True,
            "priority": 5,
            "lines": [
                {"speaker": "ren", "text": "「このメモ……先輩、裏に日付が書いてあります」"},
            ],
            "effects": [
                {"from": "player", "to": "ren", "axis": "trust", "delta": 10},
            ],
        },
        {
            "id": "midpoint",
            "kind": "fixed",
            "when": {"min_tick": 6},
            "participants": ["player", "yuki"],
            "once": True,
            "priority": 10,
            "lines": [
                {"speaker": "yuki", "text": "「雪村先生から一つだけ。焦らずに、根拠を積みなさい」"},
            ],
        },
        {
            "id": "finale",
            "kind": "ending",
            "when": {"min_tick": 7},
            "participants": ["player", "mika"],
            "once": True,
            "lines": [
                {"speaker": "mika", "text": "「犯人が分かったわ。……事件は解決よ」"},
                {"speaker": "narrator", "text": "ミステリ部の一日は、こうして幕を閉じた。"},
            ],
        },
    ],
    "initial_flags": [],
    "external_flags": [],
}


class DemoError(Exception):
    """デモの期待値と実出力が一致しなかった。"""


def _expect(condition: bool, message: str) -> None:
    """設計上の期待値を表明する（``-O`` でも消えない assert 相当）。"""
    if not condition:
        raise DemoError(message)


@dataclass(frozen=True)
class StepLog:
    """1 step の観測結果。

    Attributes:
        step: step 番号（0 始まり）。
        start_tick: step 開始時の tick。
        kind: 発火した Beat の kind。発火が無ければ None。
        beat_id: 発火した Beat ID。発火が無ければ None。
        episode_count: その step が記録した Episode 数。
    """

    step: int
    start_tick: int
    kind: str | None
    beat_id: str | None
    episode_count: int


@dataclass(frozen=True)
class DemoResult:
    """デモ1回分の結果（決定性の比較に使う）。

    Attributes:
        steps: 各 step の観測結果。
        trace: Episode ごとの要約と台詞を並べた文字列列。
        ticks: 最終的な tick 数。
        finished: エンディング発火後に終了状態になったか。
    """

    steps: tuple[StepLog, ...]
    trace: tuple[str, ...]
    ticks: int
    finished: bool

    @property
    def kinds(self) -> tuple[str | None, ...]:
        """step ごとの Beat kind（発火なしは None）。"""
        return tuple(step.kind for step in self.steps)


def build_settings(seed: int) -> WorldSettings:
    """デモ用の世界設定（放課後のミステリ部・4人・3場所・2軸）を作る。

    Args:
        seed: 世界シミュレーションの乱数シード。

    Returns:
        検証済みの WorldSettings。
    """
    characters = [
        CharacterDef(
            id="player",
            name="神崎ソウ",
            gender="male",
            personality="好奇心旺盛な新入部員。事件の匂いに弱い。",
            speech="素直で少し早口。",
            goal="失踪事件の真相を解く",
            is_player=True,
            romance_interest="none",
            sociability=60,
        ),
        CharacterDef(
            id="mika",
            name="宮下ミカ",
            gender="female",
            personality="冷静な部長。状況の整理が得意。",
            speech="落ち着いた丁寧語。",
            goal="部をまとめて事件を解決する",
            romance_interest="none",
            sociability=55,
        ),
        CharacterDef(
            id="ren",
            name="蓮見レン",
            gender="male",
            personality="観察眼の鋭い部員。証拠を静かに集める。",
            speech="短く淡々と話す。",
            goal="決定的な証拠を見つける",
            romance_interest="none",
            sociability=40,
        ),
        CharacterDef(
            id="yuki",
            name="雪村ユキ",
            gender="female",
            personality="頼れる顧問。口数は少ないが要点を突く。",
            speech="柔らかく余裕のある口調。",
            goal="部員の成長を見守る",
            romance_interest="none",
            sociability=70,
        ),
    ]
    axes = [
        AxisDef(key="affinity", label="好感度", enabled=True, initial=50),
        AxisDef(key="trust", label="信頼", enabled=True, initial=40),
    ]
    return WorldSettings(
        characters=characters,
        axes=axes,
        places=["部室", "図書室", "中庭"],
        seed=seed,
        title="放課後のミステリ部",
        theme="小さな学園ミステリ",
    )


def run_demo(pack: BeatPack, *, seed: int) -> DemoResult:
    """8 step 実行して観測結果を返す（期待値の表明は行わない）。

    Args:
        pack: 実行する BeatPack。
        seed: 世界シミュレーションの乱数シード。

    Returns:
        各 step の観測結果と Episode のトレース。
    """
    runner = StoryRunner(pack)
    sim = WorldSimulator(build_settings(seed), story=runner)
    beat_by_id = {beat.id: beat for beat in pack.beats}
    steps: list[StepLog] = []
    trace: list[str] = []
    for step_index in range(EXPECTED_TICKS):
        start_tick = sim.tick_count
        last_fired_before = dict(runner.state.last_fired)
        episodes = sim.step()
        new_ids = {
            beat_id
            for beat_id, tick in runner.state.last_fired.items()
            if last_fired_before.get(beat_id) != tick
        }
        _expect(
            len(new_ids) <= 1,
            f"step {step_index}: 1 tick に複数の Beat が発火した: {sorted(new_ids)}",
        )
        beat_id = next(iter(new_ids), None)
        if beat_id is not None:
            _expect(
                len(episodes) == 1,
                f"step {step_index}: Beat 発火 tick の Episode は1件のはず: {len(episodes)}",
            )
        steps.append(
            StepLog(
                step=step_index,
                start_tick=start_tick,
                kind=beat_by_id[beat_id].kind if beat_id is not None else None,
                beat_id=beat_id,
                episode_count=len(episodes),
            )
        )
        for ep in episodes:
            texts = " / ".join(str(d.get("text", "")) for d in ep.dialogue)
            trace.append(f"{ep.tick}|{ep.kind}|{ep.summary}|{texts}")
    return DemoResult(
        steps=tuple(steps),
        trace=tuple(trace),
        ticks=sim.tick_count,
        finished=runner.state.finished,
    )


def format_ok_line(result: DemoResult) -> str:
    """固定出力の最終行を組み立てる。

    Args:
        result: デモ結果。

    Returns:
        ``DEMO OK: fixed=<n> special=<n> ending=<n> ticks=<n>``。
    """
    kinds = result.kinds
    return (
        f"DEMO OK: fixed={kinds.count('fixed')} special={kinds.count('special')} "
        f"ending={kinds.count('ending')} ticks={result.ticks}"
    )


def check_expectations(result: DemoResult) -> None:
    """design で固定された kind 列・回数・tick 数・最終行を表明する。

    Args:
        result: デモ結果。

    Raises:
        DemoError: いずれかの期待値と一致しない場合。
    """
    _expect(result.kinds == EXPECTED_KINDS, f"kind 列が設計と一致しない: {result.kinds}")
    counts = {kind: result.kinds.count(kind) for kind in BEAT_KINDS}
    _expect(counts == EXPECTED_COUNTS, f"発火回数が設計と一致しない: {counts}")
    _expect(result.ticks == EXPECTED_TICKS, f"tick 数が設計と一致しない: {result.ticks}")
    _expect(result.finished, "エンディング発火後に finished になっていない")
    _expect(
        format_ok_line(result) == EXPECTED_LINE,
        f"最終行が設計の固定出力と一致しない: {format_ok_line(result)}",
    )


def dump_pack(path: Path) -> None:
    """内蔵 pack を検証済みの正規形 JSON（UTF-8・BOM なし）で書き出す。

    Args:
        path: 書き出し先のパス。

    Raises:
        StoryError: 内蔵 pack の検証に失敗した場合。
        OSError: 書き込みに失敗した場合（親ディレクトリ不在・権限など）。
    """
    pack = BeatPack.from_dict(BUILTIN_PACK_DATA)
    text = json.dumps(pack.to_dict(), ensure_ascii=False, indent=2)
    path.write_text(text + "\n", encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    """デモを実行し、成功時 0 / 失敗時 1 を返す。

    ``--dump-pack`` 指定時は内蔵 pack の書き出しのみを行い、デモは実行しない。

    Args:
        argv: コマンドライン引数（None は ``sys.argv``）。

    Returns:
        終了コード（0=成功、1=pack 不正・書き出し失敗・期待値不一致）。
    """
    parser = argparse.ArgumentParser(description="ストーリービート層のデモ")
    parser.add_argument(
        "--pack",
        type=Path,
        default=None,
        help="Beat JSON（期待シナリオと一致する pack の差し替え専用。省略時は内蔵 pack）",
    )
    parser.add_argument("--seed", type=int, default=42, help="世界シミュレーションの乱数シード")
    parser.add_argument(
        "--dump-pack",
        type=Path,
        default=None,
        metavar="PATH",
        help="内蔵 pack を JSON として PATH へ書き出して終了する（デモは実行しない）",
    )
    args = parser.parse_args(argv)
    if args.dump_pack is not None:
        try:
            dump_pack(args.dump_pack)
        except (StoryError, OSError) as exc:
            print(f"DUMP NG: {exc}", file=sys.stderr)
            return 1
        print(f"pack を書き出しました: {args.dump_pack}")
        return 0
    try:
        pack = (
            load_beat_pack(args.pack)
            if args.pack is not None
            else BeatPack.from_dict(BUILTIN_PACK_DATA)
        )
        first = run_demo(pack, seed=args.seed)
        second = run_demo(pack, seed=args.seed)
        _expect(first == second, "同 seed で出力が変わった（決定性違反）")
        check_expectations(first)
    except (StoryError, DemoError) as exc:
        print(f"DEMO NG: {exc}", file=sys.stderr)
        return 1
    for step in first.steps:
        if step.beat_id is not None:
            print(f"[step {step.step}] tick {step.start_tick}: {step.kind} 発火 ({step.beat_id})")
        else:
            print(f"[step {step.step}] tick {step.start_tick}: 日常 ({step.episode_count} 件)")
    print(format_ok_line(first))
    return 0


if __name__ == "__main__":
    sys.exit(main())
