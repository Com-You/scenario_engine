# サイクル内での使い方（追記実例）

design→implement→review の各工程で alloy を使う最小例。詳細手順は `../SKILL.md`、CLI 詳細は `cli.md`、落とし穴は `pitfalls.md`。

## 前提

- `harness-alloy`＋`docker-harness` 導入済み（未導入なら先に導入。`run-alloy.ps1` は exit 3 で導線を出す）。

## 例：注文フロー

### spec の一文（入力）

> 注文は必ず発送状態に到達できる。

### design でのモデル（`docs/design/order.als`）

```alloy
sig Status {}
one sig Placed, Shipped extends Status {}
sig Order { st: one Status }
pred ship[o, o2: Order] {
  o.st = Placed
  o2.st = Shipped
}
run ReachShipped { some o: Order | o.st = Shipped } for 3
check ValidStatus { all o: Order | o.st = Placed or o.st = Shipped } for 3
```

> 注意: `Status` を `abstract` にしないと Status 単独の余分な原子が許され、`st` を `one` にしないと空集合が許されて、どちらも反例になる（Docker 実測で確認）。落とし穴の典型例。

### 実行（コマンドごとに `-Command` 指定）

```powershell
powershell -File tools/agent/alloy/run-alloy.ps1 docs/design/order.als -Command ReachShipped
# → actual: SAT（到達可能）、exit 0
powershell -File tools/agent/alloy/run-alloy.ps1 docs/design/order.als -Command ValidStatus
# → actual: UNSAT（反例なし）、exit 0
```

### design への記録例（「モデル検査」節）

```markdown
## モデル検査
- モデル: `docs/design/order.als`（2026-XX-XX 実行）
- 結果: 全run SAT／全check UNSAT（`run-alloy.ps1` exit 0）
```

### review での確認例

- 記録と再実行結果の一致を確認する（再実行可。不一致は [重大]）。
- 実装の遷移（`ship()` 相当のコード）とモデルの対応を確認する（SAT≠実装保証に注意。対応が取れなければ [警告]）。
- 記録が無いのに状態機械がある場合は [提案] として指摘する（任意のため [重大]/[警告]にしない）。

## 前提条件

- 要 `harness-alloy` パック（配布先 `tools/agent/alloy/`、optional）。未導入時はランナーが exit 3 で導線を出す。
