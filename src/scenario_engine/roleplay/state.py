"""共有の世界の状態と、行動による変化。LLM は使わない。

同じ規則をブラウザ側の ``runtime/scenario_runtime.js`` も持つ。両者の一致は
``tests/test_roleplay.py`` が、周の記録を両方で再生して確かめる。
"""

from __future__ import annotations

import random

from scenario_engine.domain.relationships import apply_effects
from scenario_engine.roleplay.pack import END_BOND, FREE, TAKEN, Act, Activity, Ending, Pack


class RelationState:
    """向きのある気持ち（A→B）と、特別な関係を結んでいる組を持つ。"""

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
        self.bonds: dict[frozenset[str], str] = {}

    def band(self, source: str, target: str) -> str:
        """``source`` から ``target`` への気持ちの段階。"""
        return self.pack.band_of(self.feelings[(source, target)])

    def status(self, source: str, target: str) -> str:
        """2人の間の関係の状態。

        特別な関係を結んでいればその ID、どちらかが1人としか結べない関係を別の人と
        結んでいれば ``taken``、それ以外は ``free``。
        """
        bond = self.bonds.get(frozenset((source, target)))
        if bond is not None:
            return bond
        exclusive = [bond.id for bond in self.pack.bonds if bond.exclusive]
        return TAKEN if any(self._holds(source, target, bond) for bond in exclusive) else FREE

    def _holds(self, source: str, target: str, bond: str) -> bool:
        """どちらかが、相手以外の人とその関係を結んでいるか。"""
        pair = frozenset((source, target))
        return any(
            kind == bond and other != pair and other & pair for other, kind in self.bonds.items()
        )

    def _can_change(self, source: str, target: str, act: Act) -> bool:
        exclusive = {bond.id for bond in self.pack.bonds if bond.exclusive}
        return act.status_change not in exclusive or not self._holds(
            source, target, act.status_change or ""
        )

    def allowed(
        self, source: str, target: str, previous: str | None, *, offscreen: bool = False
    ) -> list[Act]:
        """今の関係と直前の行動で選べる行動の種類。

        Args:
            source: 行動する役。
            target: 相手の役。
            previous: 相手から受けた直前の行動。None なら自分から始める。
            offscreen: プレイヤーのいない間か。設定により、特別な関係を動かす行動を除く。
        """
        rule = self.pack.offscreen
        keep_bonds = offscreen and rule is not None and not rule.bond_changes
        band = self.band(source, target)
        status = self.status(source, target)
        return [
            act
            for act in self.pack.acts
            if (previous in act.replies_to if previous is not None else not act.replies_to)
            and band in act.bands
            and status in act.statuses
            and self._can_change(source, target, act)
            and not (keep_bonds and act.status_change is not None)
        ]

    def activities(self, source: str, target: str, period: str) -> list[Activity]:
        """プレイヤーのいない間に、``source`` が ``target`` を誘ってできる行動。"""
        if self.pack.offscreen is None:
            return []
        band = self.band(source, target)
        status = self.status(source, target)
        return [
            activity
            for activity in self.pack.offscreen.activities
            if period in activity.periods
            and source in activity.who
            and band in activity.act.bands
            and status in activity.act.statuses
        ]

    def apply(self, source: str, target: str, act: Act, *, offscreen: bool = False) -> None:
        """行動や出来事の結果を関係へ反映する。数値はパックの表だけから決まる。"""
        rule = self.pack.offscreen
        pace = rule.pace if offscreen and rule is not None else 100
        self._shift(source, target, int(act.self_delta * pace / 100))
        self._shift(target, source, int(act.other_delta * pace / 100))
        pair = frozenset((source, target))
        if act.status_change == END_BOND:
            self.bonds.pop(pair, None)
        elif act.status_change is not None:
            self.bonds[pair] = act.status_change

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
            if "status" in cond and self.bonds.get(frozenset((a, b))) != cond["status"]:
                return False
            if "band" in cond and not (self.band(a, b) == self.band(b, a) == cond["band"]):
                return False
        return True

    def snapshot(self) -> dict:
        """記録用に JSON 化できる形で返す。"""
        return {
            "feelings": {f"{a}>{b}": v for (a, b), v in sorted(self.feelings.items())},
            "bonds": sorted([*sorted(pair), bond] for pair, bond in self.bonds.items()),
        }
