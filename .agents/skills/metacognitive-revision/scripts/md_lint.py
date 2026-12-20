#!/usr/bin/env python3
"""成果物(Markdown)の機械的な自己監査。

見つけるもの
  ERROR  表の列数不一致 / 区切り行(---)のない表 / 閉じていないコードフェンス / 参照先のない §N.M・付録X(-n)
  WARN   同一階層の見出し重複 / 定義行のない要件ID参照 / --stale に一致する旧記述
  INFO   --claims: 「検証済み」「確認済み」等の主張の一覧（証拠との突き合わせ用）

使い方
  python md_lint.py DOC.md
  python md_lint.py DESIGN.md --ids-from SPEC.md --other SPEC.md --stale 'unmerge.*未実装' --claims
他文書への参照（「設計書§11」「仕様書§1.3」のように外部語が直前に付く§参照）は、--other で渡した文書の見出しに照らして検査する
（--other がなければ検査しない）。
終了コード: ERRORがあれば1（--strict ならWARNも1）
"""
import argparse, re, sys

FENCE = re.compile(r"^\s*(```|~~~)")
UNESC_PIPE = re.compile(r"(?<!\\)\|")
HEADING = re.compile(r"^(#{1,6})\s+(.*\S)\s*$")
DELIM = re.compile(r"^\s*\|?[\s:|-]+\|?\s*$")
CLAIM_WORDS = re.compile(r"検証済み|確認済み|動作確認|実動確認|テスト済み|verified|validated|tested|confirmed")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


def scan(lines):
    """(行番号, 本文, フェンス内か) を返す。フェンス開始/終了行自体もフェンス内扱い。"""
    fence, start, out = False, None, []
    for n, l in enumerate(lines, 1):
        if FENCE.match(l):
            if not fence: fence, start = True, n
            else: fence = False
            out.append((n, l, True)); continue
        out.append((n, l, fence))
    return out, (start if fence else None)


def defined_ids(lines):
    ids = set()
    for n, l, infence in scan(lines)[0]:
        if infence: continue
        m = re.match(r"^\|\s*\**([A-Z]{1,5}-\d{1,3})\**\s*\|", l)
        if m: ids.add(m.group(1))
    return ids


EXTERNAL = re.compile(r"(設計書|仕様書|design|spec)\s*(§\d+(?:\.\d+)*(?:\s*[・、,]\s*§\d+(?:\.\d+)*)*)")


def section_defs(lines):
    out = set()
    for n, l, infence in scan(lines)[0]:
        if infence: continue
        m = HEADING.match(l)
        if m:
            mm = re.match(r"^(\d+(?:\.\d+)*)\.?\s", m.group(2))
            if mm: out.add(mm.group(1))
    return out


def lint(path, ids_from=None, stale=(), claims=False, other=None):
    lines = read(path); sc, open_fence = scan(lines); errs, warns, infos = [], [], []
    if open_fence: errs.append((open_fence, "閉じていないコードフェンス"))

    # --- 表
    in_table, table_cols = False, 0
    for idx, (n, l, infence) in enumerate(sc):
        if infence:
            in_table = False; continue
        if not l.lstrip().startswith("|"):
            in_table = False; continue
        if not in_table:                                      # 表の先頭行
            table_cols = len(UNESC_PIPE.findall(l)); nxt = sc[idx + 1][1] if idx + 1 < len(sc) else ""
            if not (nxt.lstrip().startswith("|") and DELIM.match(nxt)):
                errs.append((n, "表の直後に区切り行(| --- |)がない（表として描画されない）"))
        else:
            c = len(UNESC_PIPE.findall(l))
            if c != table_cols: errs.append((n, f"表の列数不一致: {c} != {table_cols}  {l[:60]}"))
        in_table = True

    # --- 見出し・節参照・付録参照
    heads, seen = [], {}
    for n, l, infence in sc:
        if infence: continue
        m = HEADING.match(l)
        if m:
            level, text = len(m.group(1)), m.group(2); heads.append((n, level, text))
            key = (level, text)
            if key in seen: warns.append((n, f"見出し重複（{seen[key]}行目と同じ）: {text[:50]}"))
            else: seen[key] = n
    sec_defs, app_defs = set(), set()
    for _, _, t in heads:
        m = re.match(r"^(\d+(?:\.\d+)*)\.?\s", t)
        if m: sec_defs.add(m.group(1))
        m = re.match(r"^(?:付録|Appendix\s*)([A-Z])\b", t)
        if m: app_defs.add(m.group(1))
        m = re.match(r"^([A-Z]-\d+)\b", t)
        if m: app_defs.add(m.group(1))
    other_defs = section_defs(read(other)) if other else None
    for n, l, infence in sc:
        if infence: continue
        for em in EXTERNAL.finditer(l):                       # 他文書への参照は別文書の見出しで検査
            for m in re.finditer(r"§(\d+(?:\.\d+)*)", em.group(2)):
                if other_defs is not None and m.group(1) not in other_defs:
                    errs.append((n, f"他文書に参照先の節がない: {em.group(1)}§{m.group(1)}"))
        l_int = EXTERNAL.sub("", l)
        for m in re.finditer(r"§(\d+(?:\.\d+)*)", l_int):
            if m.group(1) not in sec_defs: errs.append((n, f"参照先の節がない: §{m.group(1)}"))
        for m in re.finditer(r"(?:付録|Appendix\s*)([A-Z])(?:-(\d+))?", l):
            key = m.group(1) + (f"-{m.group(2)}" if m.group(2) else "")
            if m.group(2):
                if key not in app_defs: errs.append((n, f"参照先の付録小節がない: 付録{key}"))
            elif m.group(1) not in app_defs: errs.append((n, f"参照先の付録がない: 付録{m.group(1)}"))

    # --- 要件ID（定義行 "| ID-12 |" があるプレフィックスについて、定義のないIDの参照を警告）
    defs = defined_ids(lines)
    if ids_from: defs |= defined_ids(read(ids_from))
    prefixes = {i.split("-")[0] for i in defs}
    for n, l, infence in sc:
        if infence: continue
        for m in re.finditer(r"\b([A-Z]{1,5})-(\d{1,3})\b", l):
            full = m.group(0)
            if m.group(1) in prefixes and full not in defs: warns.append((n, f"定義行のないID参照: {full}"))

    # --- 旧記述・主張
    for pat in stale:
        rx = re.compile(pat)
        for n, l, infence in sc:
            if rx.search(l): warns.append((n, f"旧記述パターン /{pat}/ に一致: {l.strip()[:70]}"))
    if claims:
        for n, l, infence in sc:
            if not infence and CLAIM_WORDS.search(l): infos.append((n, l.strip()[:110]))
    return errs, warns, infos


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("file"); ap.add_argument("--ids-from", help="要件IDの定義を持つ別文書（仕様書など）")
    ap.add_argument("--stale", action="append", default=[], help="廃止した用語・旧記述の正規表現（複数可）")
    ap.add_argument("--other", help="外部語（設計書/仕様書など）付きの§参照を検査するための相手文書")
    ap.add_argument("--claims", action="store_true", help="「検証済み」等の主張行を一覧表示")
    ap.add_argument("--strict", action="store_true", help="WARNでも失敗扱いにする")
    a = ap.parse_args()
    errs, warns, infos = lint(a.file, a.ids_from, a.stale, a.claims, a.other)
    for n, msg in sorted(errs): print(f"ERROR {a.file}:{n}: {msg}")
    for n, msg in sorted(warns): print(f"WARN  {a.file}:{n}: {msg}")
    for n, msg in sorted(infos): print(f"CLAIM {a.file}:{n}: {msg}")
    print(f"-- ERROR {len(errs)} / WARN {len(warns)}" + (f" / CLAIM {len(infos)}" if a.claims else ""))
    sys.exit(1 if errs or (a.strict and warns) else 0)


if __name__ == "__main__":
    main()
