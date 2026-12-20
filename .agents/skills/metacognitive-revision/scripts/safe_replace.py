#!/usr/bin/env python3
"""長い成果物を「手書きで再生成」せず、一意性を保証した置換で更新するための小道具。

理由: 全文を書き直すと、変更点以外が静かにずれる。置換対象が「ちょうど1か所」であることを
毎回 assert すれば、想定外の箇所を書き換えない／書き換え漏れを無言で通さない。

ライブラリとして:
    from safe_replace import rep, after_row, section
    text = rep(text, "旧文字列", "新文字列")                    # ちょうど1か所でなければ AssertionError
    text = after_row(text, "| ING-11 |", "| ING-12 | ... |")     # 行頭一致する唯一の行の直後に挿入
    text = section(text, "### 5.4 ", "## 6. ", "新しい節本文")     # 開始見出し〜終了見出し直前を置換
CLIとして:
    python safe_replace.py FILE --old '旧' --new '新'
"""
import argparse, sys


def rep(text, old, new):
    n = text.count(old)
    assert n == 1, f"置換対象が{n}か所（ちょうど1か所が必要）: {old[:70]!r}"
    return text.replace(old, new)


def after_row(text, prefix, new_rows):
    lines = text.split("\n"); idx = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    assert len(idx) == 1, f"行頭一致が{len(idx)}行（ちょうど1行が必要）: {prefix!r}"
    lines[idx[0] + 1:idx[0] + 1] = new_rows.split("\n")
    return "\n".join(lines)


def section(text, start, end, new):
    """start（見出し先頭の文字列）から end（次の見出し先頭）の直前までを new で置換。endは含めない。"""
    assert text.count(start) == 1, f"開始見出しが{text.count(start)}か所: {start!r}"
    i = text.index(start); j = text.find(end, i + len(start))
    assert j != -1, f"終了見出しが見つからない: {end!r}"
    return text[:i] + new + text[j:]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file"); ap.add_argument("--old", required=True); ap.add_argument("--new", required=True)
    a = ap.parse_args()
    with open(a.file, encoding="utf-8") as f: t = f.read()
    try: t = rep(t, a.old, a.new)
    except AssertionError as e: print("中止:", e); sys.exit(1)
    with open(a.file, "w", encoding="utf-8") as f: f.write(t)
    print("OK: 1か所を置換しました")


if __name__ == "__main__":
    main()
