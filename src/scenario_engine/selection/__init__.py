"""選択層（候補プールに依存しない ID 選択）。

公開API:
    Selectable: id / weight を持つ選択対象の Protocol。
    SelectionPolicy: 選択ポリシーの共通インターフェース。
    SelectionResult: 選択結果（候補ID または None）。
    WeightedRandomPolicy: 重み付き乱数の実装。
    SelectionError: 引数不正の例外。
"""

from scenario_engine.selection.policy import (
    Selectable,
    SelectionError,
    SelectionPolicy,
    SelectionResult,
    WeightedRandomPolicy,
)

__all__ = [
    "Selectable",
    "SelectionError",
    "SelectionPolicy",
    "SelectionResult",
    "WeightedRandomPolicy",
]
