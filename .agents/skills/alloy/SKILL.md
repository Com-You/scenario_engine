---
name: alloy
description: Alloy 6.2 で状態機械の到達性（run＝SAT期待）と不変条件（check＝UNSAT期待）をCLIで検証するスキル。設計の抜け（未接続経路・壊れた不変条件）を実装前に発見したいときに使用する。
metadata:
  triggers:
    - Alloy
    - 状態機械の検証
    - 到達性確認
    - 不変条件の確認
---

# Alloy 検証スキル

`tools/agent/alloy/run-alloy.ps1` で Alloy 6.2 の `exec` を実行し、`receipt.json` の解の有無と期待値を突合して判定します。Alloy の終了コード値は verdict に使いません。

## 前提条件（欠如時は明示エラー＋導線）

- `harness-alloy`（ラッパー配布）と `docker-harness`（Docker 基盤）を併せて選択してください。未導入時はラッパーが exit 3 で導線を出します。
- 実行イメージは `alloy:local`（`docker/Dockerfile.alloy` を build）または dev イメージ（harness-dev・project-dev。Java＋Alloy 投入済み）。
- 要 `harness-alloy` パック（配布先 `tools/agent/alloy/`、optional）。未導入時はランナーが exit 3 で導線を出す。
- 起動例は `pwsh -File` 形式で書きます（PS7 の `-Command "& ..."` はジョブ表ノイズが stdout に混じるため）。

## 手順

### 1. モデルを書く（定型は `references/state-machine.md`＋`scripts/state-machine.als.tmpl`）

```alloy
sig Node { edge: set Node }
pred cyclic { some n: Node | n in n.^edge }
run cyclic for 3
```

### 2. 実行する

```powershell
powershell -File tools/agent/alloy/run-alloy.ps1 <model.als> [-Command <sel>] [-Expect <SAT|UNSAT>]
```

- `run`＝到達性（SAT 期待: インスタンスが見つかること）、`check`＝不変条件（UNSAT 期待: 反例が無いこと）。
- 期待値は `-Expect` > ソースの `expect 0|1` 注釈（`expect 0`→UNSAT／`expect 1`→SAT）> 種別既定（run→SAT/check→UNSAT）で導出されます。
- 終了コード: 0=期待一致 / 1=期待不一致 / 2=入力・モデル誤り / 3=環境・ツール誤り / 4=内部誤り / 5=判定不能（0/1 に写像しない）。詳細は `references/cli.md`。

### 3. 判定を読む

- `全run SAT / 全check UNSAT` になるまでモデルを修正します（落とし穴は `references/pitfalls.md`）。
- 反例・インスタンス不在（exit 1）は設計漏れの候補です。まずモデルを疑い、次に設計を疑います。

## 注意

- **SAT は実装経路の存在を保証しません**。モデルの遷移系と実装コードの突き合わせ（チェックリスト）は別途回します（`references/pitfalls.md` §6）。
- **solver 由来の UNKNOWN は receipt 上 UNSAT と区別できません**。`sat4j`（有限スコープで完全）固定で前提化しています。残余リスクとして告知します。
- **時相は積極サポート対象外**です。bounded（既定 `for 10 steps`、例 `for N steps`）は組込みソルバで self-contained に実行できますが、complete（unbounded）は外部 NuSMV/nuXmv を要します。未導入時は bounded のみ・unbounded 不可と伝えます（「対応済み」と偽らない）。
- `expect 1` は対称性破壊を既定 off にする副作用があります（SAT/UNSAT 判定は不変。出典の断定はしません）。
