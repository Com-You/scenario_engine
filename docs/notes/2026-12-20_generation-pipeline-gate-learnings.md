---
date: 2026-12-20
topic: generation-pipeline 実装ゲートの学び（意味チェック境界・例外分類・承認境界・契約同期）
tags: [generation-pipeline, llm-cli, security, testing, docs-sync]
context_tags:
  domain: "scenario-engine"
  phase: "review"
  tech: [python, llm-cli]
  trigger: [persona-review, gate-warning, contract-sync]
status: confirmed
freshness: dated
review-by: 2027-06-20
confidence: 0.9
reflux_gates:
  reusability: false
  env_independence: false
  novelty: false
  harmless: true
  target_category: ""
source: "generation-pipeline 実装ゲート 4ペルソナレビュー（2026-12-20）"
---

# generation-pipeline 実装ゲートの学び

<!-- 地図JA注記: 実装ゲートの [警告] から得た境界・例外・検証・文書同期の教訓。 -->

> 実装ゲートのペルソナレビューで得た技術知見の記録。生の検証ログや PASS/FAIL 表は置かない。

## metacognition（判断の思考プロセス）

### framing
- problem: generation-pipeline の実装ゲートで、意味チェック境界・例外分類・承認境界・契約値の文書ずれが [警告] として挙がった
- constraints: 実装の契約は確定済み方針に合わせ、spec / design の本文を直接更新して一意な正本にする（追記節で二重管理しない）
- scope: 意味チェックプロンプト、CLI 例外分類、承認境界のエラーと chunk 検証、契約値の docs 同期

### alternatives_considered
- option: 確定事項を design の末尾に追記節だけで足す
  pros: 既存本文を触らない
  cons: 本文と追記が食い違い、どちらが正本か読めなくなる
  rejected: true
  rejection_reason: docs-ssot-placement の「テーマごとに正本は1つ」に反するため、該当本文を直接更新した
- option: 該当本文を直接更新する
  pros: 正本が一意になり、テストが仕様値・契約値を追える
  cons: なし
  rejected: false
  rejection_reason:

### tradeoffs
- dimension: 境界の厳格さ vs 生成成功率
  choice: 意味チェックプロンプトの 24 KiB 超過は fail-closed の不採用（リトライしない）
  rationale: 肥大は入力データ側の原因であり同条件の再試行では回復しない。stage=semantic の too_long として観測可能にする

### failure_patterns
- pattern: 意味チェックも生成と同じ境界だと思い込む
  symptom: 意味チェック用プロンプトだけ CastMember 切り詰め・24 KiB 上限・argv 肥大の検証が抜ける
  root_cause: 生成プロンプトと意味チェックプロンプトを別経路で組み立て、境界の共通化を確認していなかった
  prevention: 両プロンプトに同じ切り詰め（personality / speech / goal 各1500文字、forbidden は切り詰めない）と 24 KiB 上限を適用し、超過は PromptTooLongError で fail-closed にする
- pattern: タイムアウトを例外メッセージ文字列で判定する
  symptom: 文言変更や別の GeneratorError で timeout と llm_invalid_json の分類が壊れる
  root_cause: 例外種別ではなく `str(exc)` の部分一致に依存していた
  prevention: run_cli はタイムアウトを GeneratorTimeoutError として送出し、pipeline は例外種別で分類する（メッセージ文字列は判定しない）
- pattern: CandidateError を包む GenerationError に詳細を連結する
  symptom: 例外メッセージ経由で入力の生値（LLM 応答・pack の秘密を含み得る）がログや CLI 出力へ漏れる
  root_cause: `raise GenerationError(f"...: {exc}")` の慣用句を approval 境界でも使っていた
  prevention: 固定文言にし、`from exc` の例外チェーンだけを保持する。生値非エコーは approval 境界でも明示する
- pattern: chunk の ID 集合だけ合わせて内容ドリフトを見逃す
  symptom: approvals.json の承認済み候補と chunk の候補内容が食い違っても読み込めてしまう
  root_cause: 連番・ID 集合・件数の一致だけを検証し、候補内容の比較をしていなかった
  prevention: `Candidate.to_dict()` の完全一致を検証し、approved item 間の candidate.id 重複も拒否する
- pattern: 契約メモの確定値が spec / design に載らず、テストから正本を辿れない
  symptom: run.json のキー集合や cli_flags、環境許可リスト、例外公開面が実装と文書でずれる
  root_cause: 実装・テスト作成時の契約整理をメモ止まりにし、正本ドキュメントへ戻していなかった
  prevention: QA の契約確定値は run.json の厳密キー・意味チェック応答の厳格性・TemplateGenerator の決定的台詞・add_pending 失敗時の duplicate_id 等を本文と補足へ同期する

### applicability_conditions
when_to_use: LLM CLI を境界に持つ生成パイプラインの実装ゲート・契約同期・ドキュメントレビュー
when_not_to_use: 実行時に LLM を呼ばない純粋な決定的モジュールの通常実装

### confidence_basis
- 実装ゲートの 4 ペルソナ [警告] と確定方針、および実装の import・公開面を直接確認した
- ブロックされた [重大] はなく、修正方針と docs 同期先が一意に定まった

## question_background
generation-pipeline の実装ゲート（[重大] 0、[警告] 複数）を受け、進行役が src を修正する間に、spec / design の正本を確定仕様へ同期し、再発しやすい落とし穴を残す必要があった。

## conclusion
- 意味チェックプロンプトにも生成と同じ CastMember 切り詰め（personality / speech / goal 各1500文字、forbidden は切り詰めない）を適用し、UTF-8 24 KiB 超は `PromptTooLongError(GenerationError)`。pipeline は stage=`semantic`・reject_reason=`too_long` で fail-closed 不採用（リトライしない）と記録する。
- `run_cli` のタイムアウトは `GeneratorTimeoutError(GeneratorError)`。pipeline は `GeneratorTimeoutError` → `timeout`、その他の `GeneratorError` → `llm_invalid_json`（ともに対象リトライ）と例外種別で分類し、メッセージ文字列で判定しない。`GeneratorTimeoutError` / `PromptTooLongError` は `scenario_engine.generation` から公開する。
- `load_approved_candidates` は連番・欠番・ID 集合・件数に加えて候補内容（`Candidate.to_dict()`）の完全一致を検証し、不一致と approved item 間の candidate.id 重複を `GenerationError` にする。
- approval 境界で `CandidateError` を包む `GenerationError` は詳細を連結しない固定文言（`from exc` は保持）。
- `--run-id` / `--run` と `GenerationSettings.run_id` は `[A-Za-z0-9._-]{1,64}` に一致し、`"."` と `".."` を部分文字列として含む値（例 `a..b`）を拒否する。
- `run.json` の厳密キーは7つ（`pack` / `effects` / `seed` / `cli_flags` / `model` / `prompt_version` / `semantic_check`）。契約の確定値は spec / design の本文へ同期し、追記節の二重管理をしない。
- `freshness` は `dated`（実装契約と境界仕様に紐づくため）。6か月後に見直す。

## rationale
- 選択肢は「追記節のみ」と「本文直接更新」を比較し、docs-ssot-placement とテストが正本を辿れることを優先して本文直接更新を採用した。
- 意味チェック超過を fail-closed にしたのは、同条件リトライで回復しない入力起因の失敗であり、呼び出し回数上限を浪費しないため。
- chunk は approvals.json の派生データであるため、ID だけでなく内容の完全一致まで検証して古い chunk を確実に検出する。
- 文書同期の対象: `docs/spec/generation-pipeline.md` / `docs/design/generation-pipeline.md` の該当本文と「実装契約の補足」、`docs/tasks/generation-pipeline/201-models-llmcli.md` の受け入れ基準チェック。

## impact_reflection
- [x] コード / 設定への反映: 実装ゲート R2 で src 修正完了を確認（llm_cli.py・pipeline.py・approval.py、および独立テスト・spec/design 同期）。scripts/generation_cli.py は変更なし。
- [ ] ADR 昇格: 不要（既存 spec / design の契約確定と同期のため）

## reflux_candidate（ライブラリ還流候補）
- 他プロジェクトでも通用する教訓: 例外種別で分類する（メッセージ文字列判定を避ける）、LLM 境界のプロンプト上限を全経路で fail-closed にする、派生キャッシュの内容一致検証、例外メッセージの生値非エコー。novelty は低めのため今回は還流見送り（再検討条件: 同種の LLM 生成パイプライン案件が再発したとき）。
