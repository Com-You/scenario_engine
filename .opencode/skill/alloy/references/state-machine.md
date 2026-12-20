# 状態機械のモデル定型（G4 の references 側）

実体（雛形）は `../scripts/state-machine.als.tmpl`。ここは使い方の guidance。

## 形

```alloy
sig State { ended: lone End, /* フラグ... */ }
pred step[cur, nxt: State] { /* 遷移。フレーム条件は終端遷移から分離する */ }
pred ReachX { some s: State | s.ended = EndX }
run ReachX for 3
check Invariant { /* 不変条件 */ } for 3
```

- パラメータ名に `'` は使えない（`cur`/`nxt` を使う。落とし穴 3）。
- 抽象 sig にはコマンド毎に `exactly N Sig` を付ける（落とし穴 4）。
- Int を使う場合は bit 幅に注意（既定 4bit。落とし穴 5）。
- フレーム条件と終端代入を共存させない（落とし穴 1）。リセット対象は明示する（落とし穴 2）。
- 詳細は `pitfalls.md`（正本は `multi-ending-design.md` §2）。

## 検証の回し方

1. 各到達目標に `run Reach<ID>`（SAT 期待）。
2. 不変条件に `check`（UNSAT 期待）。
3. `全run SAT / 全check UNSAT` になるまでモデル修正。
4. SAT は実装経路を保証しないため、実装側チェックリストを別途回す（§6 caveat）。
