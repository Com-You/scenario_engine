"""共有の世界の状態と、行動による変化。LLM は使わない。

同じ規則をブラウザ側の ``runtime/scenario_runtime.js`` も持つ。両者の一致は
``tests/test_roleplay_runtime.py`` が、周の記録を両方で再生して確かめる。
"""

from __future__ import annotations

import random

from scenario_engine.domain.relationships import apply_effects
from scenario_engine.roleplay.pack import Act, Ending, Pack


class RelationState:
    """向きのある気持ち（A→B）と、交際している組を持つ。"""

    def __init__(self, pack: Pack, rng: random.Random) -> None:
        """パックの初期値に、周ごとのゆらぎを足して始める。"""
        self.pack = pack
        spread = pack.initial_spread
        self.feelings: dict[tuple[str, str], int] = {
            (a.id, b.id): apply_effects(pack.initial_feeling, rng.randint(-spread, spread))
            for a in pack.cast
            for b in pack.cast
            if a.id != b.id
        }
        self.lovers: set[frozenset[str]] = set()

    def band(self, source: str, target: str) -> str:
        """``source`` から ``target`` への気持ちの段階。"""
        return self.pack.band_of(self.feelings[(source, target)])

    def status(self, source: str, target: str) -> str:
        """``source`` から見た交際の状態。

        ``lovers``=相手と交際中、``taken``=どちらかに別の恋人がいる、``free``=それ以外。
        """
        if frozenset((source, target)) in self.lovers:
            return "lovers"
        if any(source in pair or target in pair for pair in self.lovers):
            return "taken"
        return "free"

    def allowed(self, source: str, target: str, previous: str | None) -> list[Act]:
        """今の関係と直前の行動で選べる行動の種類。

        Args:
            source: 行動する役。
            target: 相手の役。
            previous: 相手から受けた直前の行動。None なら自分から始める。
        """
        band = self.band(source, target)
        status = self.status(source, target)
        return [
            act
            for act in self.pack.acts
            if (previous in act.replies_to if previous is not None else not act.replies_to)
            and band in act.bands
            and status in act.statuses
        ]

    def apply(self, source: str, target: str, act: Act) -> None:
        """行動の結果を関係へ反映する。数値はパックの表だけから決まる。"""
        self._shift(source, target, act.self_delta)
        self._shift(target, source, act.other_delta)
        pair = frozenset((source, target))
        if act.status_change == "lovers":
            self.lovers.add(pair)
        elif act.status_change == "breakup":
            self.lovers.discard(pair)

    def _shift(self, source: str, target: str, delta: int) -> None:
        self.feelings[(source, target)] = apply_effects(self.feelings[(source, target)], delta)

    def ending(self) -> Ending:
        """今の関係に合う結末。松では固定された結末を返す。"""
        fixed = self.pack.active_ending
        for ending in self.pack.endings:
            if ending.id == fixed or (fixed is None and self._matches(ending)):
                return ending
        raise AssertionError("条件なしの結末は検証で保証されている")

    def _matches(self, ending: Ending) -> bool:
        for cond in ending.when:
            a, b = cond["pair"]
            is_lovers = frozenset((a, b)) in self.lovers
            if "status" in cond and is_lovers != (cond["status"] == "lovers"):
                return False
            if "band" in cond and not (self.band(a, b) == self.band(b, a) == cond["band"]):
                return False
        return True

    def snapshot(self) -> dict:
        """記録用に JSON 化できる形で返す。"""
        return {
            "feelings": {f"{a}>{b}": v for (a, b), v in sorted(self.feelings.items())},
            "lovers": sorted(sorted(pair) for pair in self.lovers),
        }
