"""関係値の純粋な数値操作を提供する。"""

RELATIONSHIP_MIN = 0
RELATIONSHIP_MAX = 100


def clamp_relationship(value: int) -> int:
    """関係値を 0〜100 の範囲に収める。

    Args:
        value: 範囲外の可能性がある関係値。

    Returns:
        0〜100 に収めた関係値。
    """
    return max(RELATIONSHIP_MIN, min(RELATIONSHIP_MAX, value))


def apply_effects(current: int, delta: int) -> int:
    """候補の effects 変化量を関係値に適用する。

    Args:
        current: 現在の関係値（向き付き A→B ごとに保持する）。
        delta: 候補に事前定義された変化量。LLM の出力は使わない。

    Returns:
        変化量を加えて 0〜100 に収めた関係値。
    """
    return clamp_relationship(current + delta)
