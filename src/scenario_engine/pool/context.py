"""条件評価に渡す現在の状況（コンテキスト）。"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class ConditionContext:
    """条件評価の入力となる、その時点の世界の状態。

    Attributes:
        feelings: 向き付き関係値。キーは ``(from_id, to_id, axis)``、値は 0〜100。
        place: 現在地。
        time_label: 現在の時間帯ラベル。
        flags: 現在立っているフラグ。
        participants_here: 現在同じ場所にいるキャラID。
        last_event_kind: 直前に起きた出来事の種類。無ければ None。
        tick: 現在のtick。
    """

    feelings: dict[tuple[str, str, str], int] = field(default_factory=dict)
    place: str = ""
    time_label: str = ""
    flags: set[str] = field(default_factory=set)
    participants_here: set[str] = field(default_factory=set)
    last_event_kind: str | None = None
    tick: int = 0
