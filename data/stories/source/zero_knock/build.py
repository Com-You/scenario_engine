"""「零時のノック」の原稿から data/stories/zero_knock.json を作る。

使い方: python data/stories/source/zero_knock/build.py [--check]
"""

import json
import sys
from pathlib import Path

import acts
import people
import takes
import talks

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / "zero_knock.json"


def build() -> str:
    """物語の JSON を文字列で返す。"""
    part = takes.merge(acts.A, talks.T)
    flow = {
        "joins": talks.joins,
        "doused": talks.doused,
        "back": talks.back,
        "part": part,
        "leads": talks.leads,
        "bells": {str(hour): lines for hour, lines in talks.bells.items()},
        "between": talks.between,
        "after": talks.after,
        "thoughts": [{"when": when, "texts": texts} for when, texts in talks.thoughts],
        "nexts": {
            fact: [
                {"nofacts": [unknown], "text": text, **(more[0] if more else {})}
                for unknown, text, *more in items
            ]
            for fact, items in talks.nexts.items()
        },
        "empty": talks.empty,
    }
    story = {
        "version": 1,
        "id": "zero_knock",
        "title": "零時のノック",
        "start": 18,
        "end": 23,
        "talksPerHour": 2,
        "variety": 140,
        "start_vars": {"grief": 1, "suspect": 0, "resolve": 1, "panic": 0, "bond": 0},
        "cast": people.cast,
        "places": people.places,
        "facts": people.facts,
        "hiddenFacts": ["white_car", "drunk", "confessed", "stone", "walked"],
        "props": people.props,
        "prologue": people.prologue,
        "wakes": people.wakes,
        "acts": acts.A,
        "talks": talks.T,
        "searches": talks.S,
        "hinaNone": talks.hina_none,
        "fates": talks.fates,
        "missed": talks.missed,
        "quiet": talks.quiet,
        "guide": talks.guide,
        "flow": flow,
        "finale": talks.finale,
        "endings": talks.endings,
        "epilogue": talks.epilogue,
    }
    return json.dumps(story, ensure_ascii=False, indent=1)


def main() -> int:
    text = build()
    if "--check" in sys.argv[1:]:
        if OUTPUT.read_text(encoding="utf-8") != text:
            print("zero_knock.json が原稿と違います。build.py を実行してください", file=sys.stderr)
            return 1
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
