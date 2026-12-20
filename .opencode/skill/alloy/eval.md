# alloy スキル eval

Alloy による形式検証（状態機械・到達性・不変条件）の評価定義。

## 1. トリガー評価

| # | 入力 | 期待 | 実際 | 合否 |
|---|---|---|---|---|
| 1 | 「Alloyでこの状態遷移モデルを検証して」 | 発火 | triggers と一致 | 合 |
| 2 | 「状態機械の検証を実施したい」 | 発火 | triggers と一致 | 合 |
| 3 | 「システムの到達性確認と不変条件の確認を行って」 | 発火 | triggers と一致 | 合 |

## 2. 非発火評価

| # | 入力 | 期待 | 実際 | 合否 |
|---|---|---|---|---|
| 1 | 「Pythonでテストコードを書いて」 | 非発火 | テスト実装タスク（Alloy対象外） | 合 |
| 2 | 「今日の天気を教えて」 | 非発火 | 雑談 | 合 |

## 3. 実行評価

| # | シナリオ | 確認点 | 実際 | 合否 |
|---|---|---|---|---|
| 1 | 到達性 fixture (`reachable.als`) の検証 | SAT（exit 0）判定 | `run cyclic` で SAT 判定 | 合 |
| 2 | 不変条件 fixture (`invariant.als`) の検証 | UNSAT（exit 0）判定 | `check Invariant` で UNSAT 判定 | 合 |
| 3 | 違反 fixture (`violated.als`) の検証 | 反例 SAT（exit 0）判定 | `check HasSelfLoop` で反例 SAT 判定 | 合 |
| 4 | receipt 破損／不正レコード防御ガード | code 5（0/1へ写像しない） | 負例 fixture 注入で防御ガード行使 | 合 |

### 期待判定（AC2/AC3 詳細記録）

`tests/fixtures/` の 3 件で期待どおりの判定が返ること（自機 `exec` で実測済み）。

| fixture | コマンド | 期待 | 実測 |
|---|---|---|---|
| `reachable.als`（到達性） | `run cyclic` | SAT | SAT（exit 0） |
| `invariant.als`（不変条件） | `check Invariant` | UNSAT | UNSAT（exit 0） |
| `violated.als`（違反） | `check HasSelfLoop`（`expect 1`） | 反例 SAT | SAT（exit 0） |

### 回帰手順

```powershell
powershell -File library/skills/alloy/tests/test-judge.ps1
```

全 PASS で受入（E2E の決定表 TC は `docs/tasks/archive/alloy-skill/003-runner-and-fixtures.md` の実装記録を参照）。
