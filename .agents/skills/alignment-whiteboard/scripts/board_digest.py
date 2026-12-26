"""ホワイトボードの要素一覧から、質問への回答と前回からの変更を取り出す。

入力は db_list を as_file で保存したファイル(1行1件のJSON: id, data, version, updatedAt)。
標準ライブラリだけで動き、ボードには書き込まない。
"""

import argparse
import json
import re
import sys
from datetime import UTC, datetime
from pathlib import Path


def parse_time(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def load(path):
    elements = {}
    for number, line in enumerate(Path(path).read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            doc = json.loads(line)
            if not isinstance(doc["data"], dict):
                raise TypeError("data")
            elements[doc["id"]] = doc
        except (ValueError, KeyError, TypeError) as error:
            raise ValueError(f"{path}: {number}行目を要素として読めません ({error!r})") from error
    if not elements:
        raise ValueError(f"{path}: 要素がありません")
    return elements


def is_answer(data):
    return data.get("type") == "text" and "placeholder" in data


def find_question(elements, answer):
    """同じグループで、回答欄のすぐ上にある文字を質問とみなす。"""
    data = answer["data"]
    above = [
        doc["data"]
        for doc in elements.values()
        if doc["data"].get("type") == "text"
        and not is_answer(doc["data"])
        and doc["data"].get("page", "p1") == data.get("page", "p1")
        and set(doc["data"].get("groups") or []) & set(data.get("groups") or [])
        and doc["data"].get("y", 0) < data.get("y", 0)
    ]
    return max(above, key=lambda item: item.get("y", 0))["text"] if above else "(質問不明)"


def answers(elements):
    fields = [doc for doc in elements.values() if is_answer(doc["data"])]
    fields.sort(
        key=lambda doc: (
            doc["data"].get("page", "p1"),
            doc["data"].get("y", 0),
            doc["data"].get("x", 0),
        )
    )
    return [
        (doc["id"], find_question(elements, doc), (doc["data"].get("text") or "").strip())
        for doc in fields
    ]


def label(data):
    text = data.get("text") or data.get("label") or data.get("alt") or ""
    if data.get("type") == "table":
        text = json.dumps(data.get("rows", {}), ensure_ascii=False)
    text = " / ".join(part for part in str(text).splitlines() if part.strip())
    return f"[{data.get('type', '?')}] {text}".strip()


def changes_since(elements, since):
    return [
        f"更新 {key} {label(doc['data'])}"
        for key, doc in elements.items()
        if parse_time(doc["updatedAt"]) > since
    ]


def changes_from(previous, elements):
    lines = [
        f"追加 {key} {label(doc['data'])}" for key, doc in elements.items() if key not in previous
    ]
    lines += [
        f"削除 {key} {label(doc['data'])}" for key, doc in previous.items() if key not in elements
    ]
    for key in elements.keys() & previous.keys():
        old, new = previous[key]["data"], elements[key]["data"]
        fields = sorted(name for name in old.keys() | new.keys() if old.get(name) != new.get(name))
        if fields:
            lines.append(f"変更 {key} ({', '.join(fields)}) {label(old)} → {label(new)}")
    return lines


def report(elements, since=None, previous=None):
    lines = ["# 回答"]
    for key, question, text in answers(elements):
        lines += [f"- {key} {question}", f"  → {text or '(未回答)'}"]
    if previous is not None:
        lines += ["", "# 前回の保存からの変更", *(changes_from(previous, elements) or ["なし"])]
    if since is not None:
        lines += ["", f"# {since.isoformat()} より後の更新"]
        lines += changes_since(elements, since) or ["なし"]
    numbers = [int(match[1]) for key in elements if (match := re.fullmatch(r"e(\d+)", key))]
    lines += ["", f"要素数 {len(elements)} / 次に使えるid e{max(numbers, default=0) + 1}"]
    return "\n".join(lines)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("board", help="今回保存した elements の一覧")
    parser.add_argument("--since", type=parse_time, help="前回Claudeが書き終えた時刻(ISO 8601)")
    parser.add_argument("--prev", help="前回保存した elements の一覧")
    args = parser.parse_args(argv)
    try:
        previous = load(args.prev) if args.prev else None
        print(report(load(args.board), args.since, previous))
    except (OSError, ValueError) as error:
        print(f"エラー: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
