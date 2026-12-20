"""候補プール層（ゲーム非依存）。

公開API:
    Candidate / CandidateError: 候補と検証例外。
    ConditionContext: 条件評価の入力となる現在の状況。
    ConditionError / evaluate_conditions / validate_conditions: 条件 DSL（互換ラッパ）。
    evaluate_condition_set / validate_condition_set: participants を明示する条件 DSL。
    CandidatePool / FilterResult / load_candidates: プール・絞り込み・外部入力の読込。
    CandidatePool.to_state / from_state: 実行状態（使用回数・最終使用tick）の保存復元。
    DEFAULT_RELATIONSHIP / apply_candidate_effects: effects の関係値への適用。
    PendingQueue: 承認待ちの保留キュー（上限・退避・状態の保存復元を含む）。
"""

from scenario_engine.pool.candidate import Candidate, CandidateError
from scenario_engine.pool.conditions import (
    ConditionError,
    evaluate_condition_set,
    evaluate_conditions,
    validate_condition_set,
    validate_conditions,
)
from scenario_engine.pool.context import ConditionContext
from scenario_engine.pool.effects import DEFAULT_RELATIONSHIP, apply_candidate_effects
from scenario_engine.pool.pending import PendingQueue
from scenario_engine.pool.pool import CandidatePool, FilterResult, load_candidates

__all__ = [
    "DEFAULT_RELATIONSHIP",
    "Candidate",
    "CandidateError",
    "CandidatePool",
    "ConditionContext",
    "ConditionError",
    "FilterResult",
    "PendingQueue",
    "apply_candidate_effects",
    "evaluate_condition_set",
    "evaluate_conditions",
    "load_candidates",
    "validate_condition_set",
    "validate_conditions",
]
