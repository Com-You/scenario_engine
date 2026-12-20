#!/usr/bin/env python3
"""Alloy CLI の実行結果(receipt.json)を集計し、「空虚な検証」を警告する。

実行例（Alloy 6）:
  java -jar org.alloytools.alloy.dist.jar exec -f -q -o out_dir -t text model.als
  python alloy_summarize.py out_dir
  python alloy_summarize.py out_dir --expect Naive_Preserves=cex --expect Proper_Preserves=pass --expect Reachable=sat

--expect NAME=cex|pass|sat|unsat
  cex   : check に反例がある(=この検証は問題を検出できる。ネガティブコントロール用)
  pass  : check に反例がない
  sat   : run が充足可能(=到達可能。非空虚性の証拠)
  unsat : run が充足不能
期待と違えば終了コード1。
"""
import argparse, json, os, sys


def load(out_dir):
    with open(os.path.join(out_dir, "receipt.json"), encoding="utf-8") as f:
        return json.load(f)["commands"]


def status(cmd):
    sol = cmd.get("solution") or []
    has = bool(sol and sol[0].get("instances"))
    if cmd.get("type") == "check":
        return "cex" if has else "pass"
    return "sat" if has else "unsat"


LABEL = {"cex": "反例あり(COUNTEREXAMPLE)", "pass": "反例なし(PASS・探索範囲内)", "sat": "充足可能(SAT)", "unsat": "充足不能(UNSAT)"}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out_dir"); ap.add_argument("--expect", action="append", default=[])
    a = ap.parse_args()
    cmds = load(a.out_dir); res = {n: status(c) for n, c in cmds.items()}
    for n, s in res.items(): print(f"{n:40s} {cmds[n].get('type'):6s} {LABEL[s]}")
    checks = [n for n in res if cmds[n].get("type") == "check"]; runs = [n for n in res if cmds[n].get("type") != "check"]
    bad = 0
    if checks and all(res[n] == "pass" for n in checks):
        print("\n⚠ すべての check が反例なし。モデルが緩い/空虚な可能性があります。"
              "ネガティブコントロール（わざと壊した版で反例が出ること）を確認してください。")
    if not runs: print("\n⚠ run（非空虚性の確認）が1つもありません。制約が厳しすぎて何も成立しない状態を見逃す恐れがあります。")
    elif all(res[n] == "unsat" for n in runs):
        print("\n⚠ すべての run が UNSAT。制約が矛盾しているか、モデル化の誤りで空虚です。check の結果は信用できません。")
    for e in a.expect:
        name, want = e.split("=", 1)
        if name not in res: print(f"EXPECT {name}: コマンドが存在しない"); bad += 1
        elif res[name] != want: print(f"EXPECT {name}: 期待 {want} / 実際 {res[name]}"); bad += 1
        else: print(f"EXPECT {name}: OK ({want})")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
