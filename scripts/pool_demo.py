"""候補プール・条件評価・選択・effects・保留キューを一巡する手動デモ。

放課後のミステリ部という小さなパックを使い、filter → select → effects →
mark_used → pending を決定的に実行して内部で期待値を assert する。

使い方: python scripts/pool_demo.py
成功時は最終行に DEMO OK 行を出して exit 0、失敗時は exit 1。
"""

import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scenario_engine.pool import (
    Candidate,
    CandidatePool,
    ConditionContext,
    PendingQueue,
    apply_candidate_effects,
)
from scenario_engine.selection import WeightedRandomPolicy


def _lines(a_text: str, b_text: str | None = None) -> list[dict]:
    """2人（b_text 省略時は1人）分の台詞行を作る。"""
    lines = [{"speaker": "a", "text": a_text}]
    if b_text is not None:
        lines.append({"speaker": "b", "text": b_text})
    return lines


def _build_pool() -> CandidatePool:
    """ミステリ部の小さな候補パックからプールを作る。"""
    candidates = [
        Candidate(
            id="clue-notebook",
            participants=["mika", "ren"],
            location="部室",
            time_window=["放課後"],
            conditions={
                "flags_any": ["事件ノート"],
                "relationship": {"from": "a", "to": "b", "axis": "trust", "min": 40},
                "all_participants_here": True,
            },
            lines=_lines("このページ、書き足された跡がある。", "先輩の字じゃない……よね。"),
            effects={"trust": 6},
            effects_reverse={"trust": 2},
            sets_flags=["手がかり"],
            cooldown=2,
            weight=4,
        ),
        Candidate(
            id="window-riddle",
            participants=["ren", "mika"],
            location="部室",
            conditions={
                "relationship": {
                    "from": "a",
                    "to": "b",
                    "axis": "curiosity",
                    "max": 70,
                },
                "last_event_kind": "investigation",
            },
            lines=_lines("窓の鍵、開いてたっけ？", "……開いてた。誰か入ったんだ。"),
            cooldown=0,
            tags=["riddle"],
            weight=2,
        ),
        Candidate(
            id="rooftop-rumor",
            participants=["ren", "mika"],
            lines=_lines("屋上で誰かが待ってるって噂、知ってる？", "初耳。行ってみよう。"),
            effects={"curiosity": 3},
            cooldown=2,
            weight=1,
        ),
        Candidate(
            id="archive-search",
            participants=["mika"],
            location="資料室",
            time_window=["放課後"],
            conditions={"min_tick": 5, "all_participants_here": True},
            lines=_lines("古い記録が、こんなに残ってる。"),
            cooldown=1,
            weight=1,
        ),
        Candidate(
            id="disabled-note",
            participants=["mika", "ren"],
            lines=_lines("このメモは今は使えない。", "……そうみたいだね。"),
            status="disabled",
        ),
        Candidate(
            id="lunch-only",
            participants=["mika", "ren"],
            time_window=["昼休み"],
            lines=_lines("昼休みに屋上で会おう。", "わかった。"),
        ),
        Candidate(
            id="one-shot",
            participants=["mika", "ren"],
            lines=_lines("一度きりの手がかりだ。", "大事に使おう。"),
            max_uses=1,
        ),
        Candidate(
            id="slow-burn",
            participants=["mika", "ren"],
            lines=_lines("まだ、心の準備ができてない。", "待つよ。"),
            cooldown=3,
        ),
    ]
    return CandidatePool(candidates)


def _run() -> None:
    """一連の流れを実行し、各段階の期待値を assert する。"""
    pool = _build_pool()
    pool.mark_used("one-shot", 8)
    pool.mark_used("slow-burn", 9)
    ctx = ConditionContext(
        feelings={
            ("mika", "ren", "trust"): 55,
            ("mika", "ren", "curiosity"): 50,
            ("ren", "mika", "curiosity"): 50,
        },
        place="部室",
        time_label="放課後",
        flags={"事件ノート"},
        participants_here={"mika", "ren"},
        last_event_kind="investigation",
        tick=10,
    )

    result = pool.filter_explained(ctx, limit=2)
    assert [c.id for c in result.selected] == ["clue-notebook", "rooftop-rumor"]
    assert result.truncated == ["window-riddle"]
    assert result.rejected["archive-search"] == "location:部室"
    assert result.rejected["disabled-note"] == "status:disabled"
    assert result.rejected["lunch-only"] == "time_window:放課後"
    assert result.rejected["one-shot"] == "used_up:1/1"
    assert result.rejected["slow-burn"] == "cooldown:2"
    assert list(result.rejected) == sorted(result.rejected)

    exhausted = CandidatePool(
        [
            Candidate(
                id="rare-event",
                participants=["mika"],
                lines=[{"speaker": "narrator", "text": "部室はしんと静まり返っていた。"}],
                conditions={"min_tick": 999},
            )
        ]
    )
    assert exhausted.filter(ctx, limit=5) == []
    pending = PendingQueue()
    queued = pending.enqueue(
        {"candidate_hint": "rare-event", "place": ctx.place}, "no_eligible_candidate"
    )
    assert queued is not None
    assert queued["status"] == "pending"
    assert len(pending.items("pending")) == 1
    resolved = pending.resolve(queued["id"], "approved")
    assert resolved["status"] == "approved"
    assert len(exhausted.all()) == 1

    rng = random.Random(5)
    state = rng.getstate()
    assert WeightedRandomPolicy(rng).select([]) is None
    assert rng.getstate() == state

    chosen = WeightedRandomPolicy(random.Random(11)).select(result.selected)
    assert chosen in [c.id for c in result.selected]
    heavy_null = WeightedRandomPolicy(random.Random(2), null_weight=1_000_000)
    assert heavy_null.select(result.selected) is None

    chosen_candidate = next(c for c in result.selected if c.id == chosen)
    feelings = {
        ("mika", "ren", "trust"): 99,
        ("ren", "mika", "trust"): 99,
        ("ren", "mika", "curiosity"): 99,
    }
    records = apply_candidate_effects(chosen_candidate, feelings)
    assert records
    assert all(r["before"] == 99 and r["after"] == 100 for r in records)
    assert all(0 <= value <= 100 for value in feelings.values())

    updated = pool.mark_used(chosen, ctx.tick)
    assert updated.used_count == 1
    assert pool.last_used(chosen) == ctx.tick
    after_use = pool.filter_explained(ctx, limit=2)
    assert chosen not in [c.id for c in after_use.selected]
    assert after_use.rejected[chosen] == "cooldown:2"

    print(
        f"DEMO OK: selected={len(result.selected)} "
        f"pending={len(pending.items())} effects={len(records)}"
    )


def main() -> int:
    """デモを実行し、成功時 0 / 失敗時 1 の終了コードを返す。"""
    try:
        _run()
    except Exception as exc:  # noqa: BLE001 - デモは失敗理由を表示して exit 1
        print(f"DEMO FAILED: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
