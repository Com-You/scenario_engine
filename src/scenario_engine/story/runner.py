"""ストーリービートの発火判定・状態管理。

``next_beat`` は状態を変えずに次の Beat を選び、``fire`` が再検証して
effects・フラグ・使用記録を更新する。数値の更新はプログラムが行う。
"""

from __future__ import annotations

import copy
from collections.abc import Callable, Collection, Mapping, MutableMapping
from dataclasses import dataclass, replace
from types import MappingProxyType
from typing import TypeGuard

from scenario_engine.domain.relationships import apply_effects
from scenario_engine.pool.conditions import evaluate_condition_set
from scenario_engine.pool.context import ConditionContext
from scenario_engine.story.beats import Beat, BeatPack, StoryError

TICK_MAX = 10**9
DEFAULT_RELATIONSHIP = 50
KIND_ORDER = {"ending": 0, "special": 1, "fixed": 2}
EFFECT_RECORD_KEYS = frozenset({"from", "to", "axis", "delta", "before", "after"})
STATE_KEYS = frozenset({"flags", "used", "last_fired", "finished"})

EffectApplier = Callable[[str, str, str, int], dict]


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _require_bool(value: object, label: str) -> bool:
    """厳格な bool であることを検証して返す。"""
    if not isinstance(value, bool):
        raise StoryError(f"{label}: 真偽値で指定してください")
    return value


def _normalize_flags(value: object, label: str) -> frozenset[str]:
    """文字列のコレクションを検証し、frozenset に正規化する。"""
    if isinstance(value, str) or not isinstance(value, (list, tuple, set, frozenset)):
        raise StoryError(f"{label}: 文字列のコレクションで指定してください")
    items = list(value)
    for item in items:
        if not isinstance(item, str) or not item.strip():
            raise StoryError(f"{label}: 非空の文字列にしてください")
    if len(set(items)) != len(items):
        raise StoryError(f"{label}: 重複を含めないでください")
    return frozenset(items)


def _normalize_last_fired(value: object) -> dict[str, int]:
    """Beat ID → tick の対応を検証し、通常の辞書として返す。"""
    if not isinstance(value, Mapping):
        raise StoryError("last_fired: オブジェクトで指定してください")
    result: dict[str, int] = {}
    for beat_id, tick in value.items():
        if not isinstance(beat_id, str) or not beat_id.strip():
            raise StoryError("last_fired: キーは Beat ID にしてください")
        if not _is_int(tick) or not 0 <= tick <= TICK_MAX:
            raise StoryError(f"last_fired: 値は 0〜{TICK_MAX} の整数にしてください")
        result[beat_id] = tick
    return result


def _declared_flags(pack: BeatPack) -> frozenset[str]:
    """状態が取り得るフラグの宣言集合を返す。"""
    declared = pack.initial_flags | pack.external_flags
    for beat in pack.beats:
        declared |= beat.sets_flags
    return declared


def _validate_invariants(
    flags: frozenset[str],
    used: frozenset[str],
    last_fired: Mapping[str, int],
    finished: bool,
    pack: BeatPack,
) -> None:
    """StoryState の不変条件を pack に対して両方向で検証する。

    Raises:
        StoryError: 不変条件のいずれかに違反した場合。
    """
    if set(last_fired) != set(used):
        raise StoryError("last_fired: used と同じ Beat 集合にしてください")
    if not used <= pack.beat_ids:
        raise StoryError("used: BeatPack に存在する Beat ID にしてください")
    declared = _declared_flags(pack)
    if not flags <= declared:
        raise StoryError("flags: 宣言済みのフラグのみにしてください")
    if len(flags) > len(declared) or len(used) > len(pack.beat_ids):
        raise StoryError("flags/used: 宣言集合を超えないでください")
    ending_used = any(beat.kind == "ending" and beat.id in used for beat in pack.beats)
    if finished != ending_used:
        raise StoryError("finished: ending の発火状態と一致させてください")


@dataclass(frozen=True)
class StoryState:
    """ストーリーの実行状態（スナップショット可能な値）。

    Attributes:
        flags: 立っているグローバルフラグ。
        used: 発火した全 Beat ID（once か否かを問わない）。
        last_fired: Beat ID → 最終発火 tick（内部は MappingProxyType）。
        finished: エンディング発火済みか。
    """

    flags: frozenset[str]
    used: frozenset[str]
    last_fired: Mapping[str, int]
    finished: bool

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す（フラグ・Beat はソート順）。

        Returns:
            ``flags`` / ``used`` / ``last_fired`` / ``finished`` を含む新しい辞書。
        """
        return {
            "flags": sorted(self.flags),
            "used": sorted(self.used),
            "last_fired": {
                beat_id: self.last_fired[beat_id] for beat_id in sorted(self.last_fired)
            },
            "finished": self.finished,
        }

    @classmethod
    def from_dict(cls, data: object, *, pack: BeatPack) -> StoryState:
        """JSON 由来の辞書から状態を復元し、pack に対する不変条件を検証する。

        Args:
            data: ``to_dict`` が返す形式の辞書。
            pack: 検証の基準になる BeatPack。

        Returns:
            検証済みの状態（last_fired は MappingProxyType）。

        Raises:
            StoryError: 型・未知キー・不変条件の違反がある場合。
        """
        if not isinstance(data, dict):
            raise StoryError("state: オブジェクトで指定してください")
        if set(data) - STATE_KEYS:
            raise StoryError("state: 未知のキーがあります")
        if STATE_KEYS - set(data):
            raise StoryError("state: 必須のキーが不足しています")
        for key in ("flags", "used"):
            if not isinstance(data[key], list):
                raise StoryError(f"{key}: 文字列のリストで指定してください")
        flags = _normalize_flags(data["flags"], "flags")
        used = _normalize_flags(data["used"], "used")
        last_fired = _normalize_last_fired(data["last_fired"])
        finished = _require_bool(data["finished"], "finished")
        _validate_invariants(flags, used, last_fired, finished, pack)
        return cls(
            flags=flags,
            used=used,
            last_fired=MappingProxyType(last_fired),
            finished=finished,
        )


@dataclass(frozen=True)
class StoryOutcome:
    """``fire`` の結果。

    Attributes:
        beat_id: 発火した Beat ID。
        kind: Beat の種別。
        effects: 適用記録（各 ``{"from","to","axis","delta","before","after"}``）。
        flags_set: 立てたフラグ（ソート順）。
        flags_cleared: 消したフラグ（ソート順）。
        finished: 発火後に終了状態になったか。
    """

    beat_id: str
    kind: str
    effects: tuple[dict, ...]
    flags_set: tuple[str, ...]
    flags_cleared: tuple[str, ...]
    finished: bool


def clamp_applier(feelings: MutableMapping[tuple[str, str, str], int]) -> EffectApplier:
    """関係値を clamp しながら feelings を更新する既定の適用関数を作る。

    キーが無い場合は既定値 50 を起点にし、clamp は
    ``domain.relationships.apply_effects`` に委譲する。適用中の例外による
    feelings の部分更新は許容し、巻き戻しは呼び出し側の責務とする。

    Args:
        feelings: 向き付き関係値の辞書。返す関数がその場で更新する。

    Returns:
        ``(from_id, to_id, axis, delta)`` を受け取り、適用記録を返す関数。
    """

    def apply_effect(from_id: str, to_id: str, axis: str, delta: int) -> dict:
        """1件の変化を適用して記録を返す。"""
        key = (from_id, to_id, axis)
        before = feelings.get(key, DEFAULT_RELATIONSHIP)
        if not _is_int(before):
            raise StoryError("feelings: 関係値は整数で保持してください")
        if not _is_int(delta):
            raise StoryError("delta: 整数で指定してください")
        after = apply_effects(before, delta)
        feelings[key] = after
        return {
            "from": from_id,
            "to": to_id,
            "axis": axis,
            "delta": delta,
            "before": before,
            "after": after,
        }

    return apply_effect


class StoryRunner:
    """Beat の判定・発火・状態管理を行う。

    状態は内部に閉じ、``state`` はコピーを返す。``next_beat`` は純粋判定で、
    ``fire`` のみが状態を変更する。
    """

    def __init__(self, pack: BeatPack) -> None:
        """BeatPack から空の実行状態を初期化する。

        Args:
            pack: 検証済みの BeatPack。

        Raises:
            StoryError: BeatPack でない場合。
        """
        if not isinstance(pack, BeatPack):
            raise StoryError("pack: BeatPack で指定してください")
        self._pack = pack
        self._beats = {beat.id: beat for beat in pack.beats}
        self._state = StoryState(
            flags=frozenset(pack.initial_flags),
            used=frozenset(),
            last_fired=MappingProxyType({}),
            finished=False,
        )

    @property
    def state(self) -> StoryState:
        """現在状態のコピーを返す（last_fired も複製する）。"""
        return StoryState(
            flags=self._state.flags,
            used=self._state.used,
            last_fired=MappingProxyType(dict(self._state.last_fired)),
            finished=self._state.finished,
        )

    def _eligible(self, beat: Beat, ctx: ConditionContext) -> bool:
        """once・cooldown の判定を通過するか。"""
        if beat.once and beat.id in self._state.used:
            return False
        last = self._state.last_fired.get(beat.id)
        return last is None or ctx.tick - last >= beat.cooldown

    def next_beat(self, ctx: ConditionContext) -> Beat | None:
        """次に発火すべき Beat を状態を変えずに返す。

        エンディング・特別シーン・共通シーンの順に優先し、同種は
        priority 降順 → ID 昇順で選ぶ。1 tick につき最大1件。

        Args:
            ctx: 現在の状況。

        Returns:
            発火対象の Beat。``conditions`` は内部と独立した読み取り専用の
            コピーで、書き換えても内部状態に波及しない。該当が無ければ None。

        Raises:
            StoryError: ctx が ConditionContext でない場合。
            CandidateError: 条件 DSL の評価で引数が不正な場合。
        """
        if not isinstance(ctx, ConditionContext):
            raise StoryError("ctx: ConditionContext で指定してください")
        if self._state.finished:
            return None
        candidates = [
            beat
            for beat in self._pack.beats
            if self._eligible(beat, ctx)
            and evaluate_condition_set(dict(beat.conditions), beat.participants, ctx)
        ]
        if not candidates:
            return None
        selected = min(
            candidates, key=lambda beat: (KIND_ORDER[beat.kind], -beat.priority, beat.id)
        )
        return replace(selected, conditions=copy.deepcopy(dict(selected.conditions)))

    def fire(
        self,
        beat_id: str,
        ctx: ConditionContext,
        *,
        apply_effect: EffectApplier | None = None,
        known_speakers: Collection[str] | None = None,
    ) -> StoryOutcome:
        """Beat を発火し、状態と effects を更新する。

        適用前に once・cooldown・条件・speaker を再検証する（TOCTOU 対策）。
        effects の適用中に例外が起きた場合、状態は更新しない。

        Args:
            beat_id: 発火する Beat ID。
            ctx: 現在の状況。
            apply_effect: 関係値の適用関数。effects がある場合は必須。
            known_speakers: 既知の話者ID集合。None は検証しない。

        Returns:
            適用記録とフラグ更新を含む結果。

        Raises:
            KeyError: 未知の Beat ID の場合。
            StoryError: 終了後・once 済み・cooldown 未経過・条件不成立・
                未知の speaker・apply_effect 欠落・tick 不正の場合。
        """
        beat = self._beats.get(beat_id) if isinstance(beat_id, str) else None
        if beat is None:
            raise KeyError(beat_id)
        if not isinstance(ctx, ConditionContext):
            raise StoryError("ctx: ConditionContext で指定してください")
        self._validate_tick(ctx.tick)
        if self._state.finished:
            raise StoryError("beat: 終了後は発火できません")
        if beat.once and beat.id in self._state.used:
            raise StoryError("beat: once の Beat は発火済みです")
        last = self._state.last_fired.get(beat.id)
        if last is not None and ctx.tick - last < beat.cooldown:
            raise StoryError("beat: cooldown が経過していません")
        if not evaluate_condition_set(dict(beat.conditions), beat.participants, ctx):
            raise StoryError("beat: 条件が成立していません")
        speakers = self._normalize_speakers(known_speakers)
        if speakers is not None:
            for line in beat.lines:
                if line.speaker != "narrator" and line.speaker not in speakers:
                    raise StoryError("lines: speaker は既知のキャラID か narrator にしてください")
        if beat.effects and apply_effect is None:
            raise StoryError("effects: 適用関数が指定されていません")
        records: list[dict] = []
        if apply_effect is not None:
            for effect in beat.effects:
                record = apply_effect(effect.from_id, effect.to_id, effect.axis, effect.delta)
                if not isinstance(record, dict) or not EFFECT_RECORD_KEYS <= set(record):
                    raise StoryError(
                        "effects: 適用記録は from/to/axis/delta/before/after を含む辞書に"
                        "してください"
                    )
                records.append(record)
        new_flags = (self._state.flags - beat.clears_flags) | beat.sets_flags
        last_fired = dict(self._state.last_fired)
        last_fired[beat.id] = ctx.tick
        new_state = StoryState(
            flags=new_flags,
            used=self._state.used | {beat.id},
            last_fired=MappingProxyType(last_fired),
            finished=self._state.finished or beat.kind == "ending",
        )
        self._state = new_state
        return StoryOutcome(
            beat_id=beat.id,
            kind=beat.kind,
            effects=tuple(records),
            flags_set=tuple(sorted(beat.sets_flags)),
            flags_cleared=tuple(sorted(beat.clears_flags)),
            finished=new_state.finished,
        )

    def set_external_flag(self, flag: str) -> None:
        """external_flags に宣言されたフラグを立てる（冪等）。

        終了後も呼べるが、終了状態では条件判定に影響しない。

        Args:
            flag: 立てるフラグ名。

        Raises:
            StoryError: 非文字列・空、または external_flags に宣言されていない場合。
        """
        if not isinstance(flag, str) or not flag.strip():
            raise StoryError("flag: 非空の文字列で指定してください")
        if flag not in self._pack.external_flags:
            raise StoryError("flag: external_flags に宣言されたフラグにしてください")
        if flag in self._state.flags:
            return
        self._state = StoryState(
            flags=self._state.flags | {flag},
            used=self._state.used,
            last_fired=self._state.last_fired,
            finished=self._state.finished,
        )

    def restore(self, state: StoryState) -> None:
        """保存状態を検証して差し替える（initial_flags は再適用しない）。

        Args:
            state: 復元する状態。

        Raises:
            StoryError: StoryState でない、または pack に対する不変条件の違反がある場合。
        """
        if not isinstance(state, StoryState):
            raise StoryError("state: StoryState で指定してください")
        flags = _normalize_flags(state.flags, "flags")
        used = _normalize_flags(state.used, "used")
        last_fired = _normalize_last_fired(state.last_fired)
        finished = _require_bool(state.finished, "finished")
        _validate_invariants(flags, used, last_fired, finished, self._pack)
        self._state = StoryState(
            flags=flags,
            used=used,
            last_fired=MappingProxyType(last_fired),
            finished=finished,
        )

    def restore_dict(self, data: dict) -> None:
        """JSON 由来の辞書から状態を復元する。

        ``StoryState.from_dict`` で pack に対する不変条件を検証してから
        ``restore`` で差し替える（検証に失敗した場合、状態は変わらない）。

        Args:
            data: ``StoryState.to_dict`` が返す形式の辞書。

        Raises:
            StoryError: 型・未知キー・不変条件の違反がある場合。
        """
        self.restore(StoryState.from_dict(data, pack=self._pack))

    @staticmethod
    def _normalize_speakers(
        known_speakers: Collection[str] | None,
    ) -> frozenset[str] | None:
        """known_speakers を集合へ正規化する（None は検証スキップ）。"""
        if known_speakers is None:
            return None
        if isinstance(known_speakers, str) or not isinstance(known_speakers, Collection):
            raise StoryError("known_speakers: 文字列のコレクションで指定してください")
        return frozenset(known_speakers)

    @staticmethod
    def _validate_tick(tick: object) -> None:
        """tick が 0〜10^9 の整数（bool 不可）であることを検証する。"""
        if not _is_int(tick) or not 0 <= tick <= TICK_MAX:
            raise StoryError(f"tick: 0〜{TICK_MAX} の整数で指定してください")
