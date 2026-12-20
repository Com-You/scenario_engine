"""Fixture: cyclomatic complexity 4 (three decision points)."""

def choose(value, limit, flag):
    if value < 0:
        return "negative"
    if value > limit:
        return "over"
    if flag:
        return "flagged"
    return "normal"
