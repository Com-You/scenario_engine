---
name: loop
description: 「ループ開始/再開」で loop-spec に沿い SDD を自動運転。自律レベル L1〜L4（L3=ボード必須の常用無人、L4=allow_* 差分のみ）。Use when the user says ループ開始 or ループ再開, or wants autonomous iteration toward a deployable state without breaking the SDD gates.
metadata:
  triggers:
    - ループ開始
    - ループ再開
---

# loop: 自走ループモード

## 目的
ループスペックに沿って既存フェーズ(specify → design → tasks → implement → review → release)を進め、**デプロイ可能な状態と必要なドキュメントが揃うまで**タスクを消化する。

## 大原則(非破壊)
- フェーズを置き換えない。各フェーズスキルをそのまま呼び出す。
- **依存**: 各フェーズスキルと docs/templates/ の loop-spec / persona-board / retro / deploy。部分導入では動作しない。
- **loop-spec の初回 approved・レベル変更（ハンドオフ／昇格）は常に人間必須**（ボードでも代行しない）。
- **L3/L4**: ペルソナボード必須。凍結後の spec/design 等のゲートはボード（**証拠必須**）→ [references/persona-board.md](references/persona-board.md)
- **L1/L2**: ボードなし（L2 で任意可）。spec/design / loop-spec の approved は人間。
- 危険操作(git commit / push / 依存追加 / デプロイ実行): 既定は人間承認。**`allow_*` 例外は L4 のみ**。依存追加と破壊的 git は常に人間／禁止。
- デプロイ実行は完了報告ではやらない（L4+`allow_deploy` または明示指示のみ）。
- ループスペック(`docs/loop/*.md`)なしで反復を開始しない。
- **level を口頭だけで変えない**（loop-spec 更新 + 人承認が必要）。

## 追加リソース(必要なときだけ読む)
- **L3 / L4（ペルソナボード）** → [references/persona-board.md](references/persona-board.md)
- **「ループ再開」・コンテキスト新鮮化・ワークフロー昇格** → [references/resume-context.md](references/resume-context.md)
- **「ループ監査」・人間側の運用要請** → [references/audit-and-human.md](references/audit-and-human.md)
- **状態機械・遷移・不変条件の検証** → `alloy` スキル（任意。`skills-style`＋`harness-alloy`＋Docker実行基盤と併せて選択。到達性run＝SAT・不変条件check＝UNSAT）

## 自律レベル

| | L1 | L2 | L3 | L4 |
|---|---|---|---|---|
| **一言** | 付き添い | 区間自動 | 長距離＋ボード（常用無人） | L3＋`allow_*`（稀） |
| **ボード** | なし | なし（任意） | **必須** | **必須** |
| **レビュー** | 人の都度確認 | エージェント review（[重大]で停止）。旧「ボードなしL3」の security-review ゲートはここへ吸収可 | ペルソナボード（証拠必須） | 同左 |
| **タスク後** | 人待ち | 自動継続 | ボードゲートで無人継続 | 同左 |
| **commit/push/デプロイ** | 人 | 人 | 人（allow 使わない） | 人 or `allow_*`（**allow 変更は人間必須**） |

選定目安: 初めて／曖昧 → L1 ／ 人が見ながら連続 → L2 ／ **方針後に任せる → L3** ／ 危険操作までオプトイン → L4（稀）。

**互換**: 旧「L3 = ボードなし + review/security-review」は **廃止し L2 に吸収**。口頭「L4でやって」でボード付き長距離なら中身は **L3** と呼ぶ。

### 途中ハンドオフ
1. 人が spec/design まで固めたら → loop-spec を **L3** に更新 + **ボード凍結** + **人承認** → 実装〜
2. `allow_*` が必要になったら → **L4 に再承認付き昇格**（allow 変更は人間必須）
3. 同じ loop-spec の `level` を口頭だけで変えない（禁止）

## 手順

### フェーズA: ループスペック作成(開始時に必須)
1. `docs/templates/loop-spec-template.md` → `docs/loop/<ゴール名>.md`
2. 対話で埋める: ゴール、デプロイ種別、マイルストーン(M0)、**level**、停止条件、反復上限
   - **L3/L4**: ボード編成・凍結（[persona-board.md](references/persona-board.md)）。`docs/loop/<ゴール名>-board.md` 必須
   - **L4 のみ**: `allow_*`（既定すべて false）
   - ワークフロー構成は分割シグナルが 2 つ以上なら AI が起草して提案（任意）
3. `draft` 提示 → **人間の approved** までフェーズBへ進まない（ボードは loop-spec 初回を代行しない）

### フェーズB: 状態判定と SDD チェーン
未整備のものだけ進める:
- spec/design/tasks 未作成 → 各フェーズスキル（発動条件該当時は `specify`→`atdd`→`design` または `design`→`atdd`→`tasks` を経由。判定は atdd SKILLの判定表）
- **L1/L2**: approved は人間待ちで一旦停止
- **L3/L4（ボード凍結後）**: ボード審査（証拠必須）。初回から L3 を選んだ場合の凍結後 spec/design もボード可。受け入れシナリオ確定をボード凍結の前提条件とし、走行中のシナリオ改訂は停止→人承認→再凍結の経路に寄せる

### フェーズC: 反復ループ(レベル別)
共通の 1 反復:
1. todo → `in_progress`（implement）
2. 小さく実装 → `powershell -File tools/agent/verify.ps1`
   - ※ `verify.ps1` が **Exit Code 2（検証対象・ツールが0件）** を返した場合は、アプリコードのバグではなく検証ハーネスや言語環境の未整備を意味する。コードの修正ループを繰り返すのではなく、AGENTS.md の検証コマンドや package.json / pyproject.toml 等のテストスクリプト設定を確認・整備すること。
3. 失敗 → 修正して再検証（同一原因で規定回連続なら停止）
4. 成功 → 受け入れ実地確認 → `done` → ログ

| レベル | 反復後 |
|---|---|
| L1 | 報告して人確認待ち |
| L2 | 自動継続。各完了前に review（[重大]で停止）。security-review を推奨ゲートとして含めてよい |
| L3 | ボードゲートを満たせば無人継続（allow なし） |
| L4 | 同 L3 + 許可された `allow_*` のみ例外 |

ゲート通過条件（L3/L4）: ボード判定ログに「全ペルソナ判定＋証拠＋審査方式」の3点セットが揃うこと。審査方式は `分離:可・サブエージェント審査` / `分離:不可・同文脈審査` のいずれかを明記する。L4 で分離可の環境なのに同文脈で済ませた場合はゲート不成立（L1/L2 には適用しない）。詳細は [persona-board.md](references/persona-board.md)。

進捗はファイルに蓄積。詳細は [resume-context.md](references/resume-context.md)。

### フェーズD: 完了条件の充足確認
1. 全タスク done + verify OK
2. AGENTS.md「ドキュメント完成基準」（README／設計／機能文書／用語・notes／deploy 文書）
3. release スキルでリリース前チェック + ノート案
4. 完了報告。**デプロイ実行はしない**（手順書まで）。ワークツリー利用時は **人間承認後にエージェントがブランチをベースへマージし worktree を削除**する（承認なしの自動マージはしない）
5. 閉loop: M5充足（全タスク done＋verify OK＋Retro＋cost JSON 確定）後に人間に閉loop承認を求め、承認後に `status: approved→done` へ更新しコミットする（閉loop）。デプロイ実行はしない

### フェーズE: ログとハンドオフ
- 反復ログは **`docs/loop/<ゴール名>-iterations.md`** へ追記（loop-spec 本体の frontmatter は制御面。エージェントが書き換えない。ただしM5充足後の閉loop更新は人間承認後に限りエージェントが実行できる）
- 停止時はサマリー + 選択肢 +「『ループ再開』で続きから」を添える
- **走行実績 JSON**:
  - **loop-runner を使った走行**: runner が終了時に `docs/loop/cost/runs/<goal>__<yyyyMMdd-HHmmss>.json` を書く（`written_by: loop-runner`。エージェントは二重書き込みしない）
  - **runner を使わない対話ループ**の L3/L4 停止・完了時のみ: エージェントが同パスへ **1本だけ**書く（schema `loop-cost/v1`）。毎反復は書かない。`tokens` / `cost` は実測できたときだけ入れ、無ければ `null`（**推測禁止**）
   - 書式は `docs/loop/cost/schema.md` / `example.json`。閲覧は人が `powershell -File scripts/build-loop-cost-viewer.ps1` → `docs/loop/cost/viewer.html`（skill root 相対。旧パス `tools/agent/build-loop-cost-viewer.ps1` は互換維持・次 major 版で削除予定。版番号は release 時に確定）

### フェーズF: 振り返り(Retro)
`docs/loop/<ゴール名>-retro.md`。ルール文書への反映は提案止まり。還流候補は import-knowledge へ。

## 停止条件(いずれかで即停止)
- verify 同一原因の連続失敗（既定 3）
- 進捗ゼロ反復が連続（`no_progress_limit`、既定 3。要判断）
- loop-spec frontmatter の走行中改変（`spec_tampered`。人の確認）
- 曖昧性 → 該当フェーズへ差し戻し
- 判断材料不足 → 質問待ち（全レベル）
- **L3/L4: ボードが合意できない**（同一 [重大] が 3 周など）
- ハードリミット（max_iterations / time_limit / budget 宣言）
- 危険操作の承認が必要（L4 の有効な `allow_*` を除く）
- 完了条件の充足

## 相談・壁打ち(常時許可)
- 「相談」「壁打ち」等にはいつでも応じる。ゴール・ペルソナ・spec/design 変更は文書更新→再承認（L3/L4 はボード再審査、loop-spec／凍結変更は人間）。凍結の直接解除はしない。

## 禁止
- approved の偽装・自己承認（L3/L4 でもボードなし／証拠なしの approved は無効）
- 承認なしの commit / push / 依存追加 / デプロイ実行（L4+allow の範囲外）
- ループスペック無し・draft のままの反復開始
- ゴール・ペルソナ定義の無断凍結解除
- level の口頭だけの変更

## 前提条件

- 要 `harness-verify` パック（配布先 `tools/agent/verify.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-build-loop-cost-viewer` パック（配布先 `tools/agent/build-loop-cost-viewer.ps1`）。未導入時は配布漏れ（init-project で再配布）。
