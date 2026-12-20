# Retro: generation-pipeline

- 日時: 2026-12-20
- ループ: `docs/loop/generation-pipeline.md`（L4）
- 結果: オフライン生成パイプライン（列挙・生成・検証・意味チェック・承認ストア・人の操作 CLI・層宣言・独立テスト）を実装。verify 841 passed・architecture Tier1 0 / exit 0・generation テスト 283 passed（独立テスト 269 + smoke 14）・4ペルソナの実装ゲート承認（R2）。未決 U-021 / U-022 は継続。

## うまくいったこと

- spec / design / tasks 承認済みからの再開プロトコル（候補1件を自動選択）で不要な再承認を省き、Task 202〜205 を直列に完遂した。
- 実装（Task 202 / 203）・独立テスト（Task 204）・文書同期（Task 205）を別サブエージェントに分離。テスト担当は `src/scenario_engine/generation/` と smoke を読まず、spec / design と公開契約メモから 258 テスト（回帰追加後 269）を作成した。
- 公開契約メモを実装とテスト双方へ渡し、API 形状の主要な齟齬を事前に避けた。メモ止まりの曖昧点はゲートで docs 同期条件として回収した。
- 4ペルソナを分離サブエージェントの並列 R1 → 修正統合 → 同セッション R2 で運用。実測プローブ付きの指摘（意味チェックプロンプト 24 KiB、chunk 内容ドリフト、生値エコー、timeout 結線）をすべて回帰テストに固定できた。
- 各タスク後に `verify.ps1` を実行し、最終的に 841 passed / ruff・format・mypy OK / architecture exit 0 / 両デモ OK を確認した。

## 詰まったこと

- 公開契約メモに閉じていた実装確定値（`run.json` キー、`a..b` の拒否、`last_prompt` / `last_response`、`add_pending` 失敗→`duplicate_id` 等）が spec / design に反映されておらず、R1 で QA が「テストから正本を追えない」と指摘した。
- 意味チェック用プロンプトを「生成と同じ境界」と書きながら、切り詰め・24 KiB 上限を生成側にのみ実装していた。巨大な契約内結果では argv 肥大により `llm_invalid_json` に誤分類され得た。
- timeout の分類が例外メッセージ文字列の部分一致に依存していた（文言変更で黙って劣化する）。
- approval 境界で `CandidateError` の詳細を連結し、入力生値が例外メッセージ・CLI stderr へエコーされ得た。
- chunk を ID 集合・件数のみで照合していたため、承認済み候補の内容ドリフトを見逃した。
- 独立テスト作成時の曖昧点 5 件が契約メモ止まりで docs に残らなかった。

## 改善提案（次回）

1. 実装・テスト開始前に「契約確定値」を spec / design へ先に同期する（contract-first docs sync）。テスト担当へ渡す契約メモは docs の該当節を指す形にし、メモ独自の確定値を残さない。
2. 「同じ境界」と書いたら、対になる全経路（生成・意味チェック・CLI・ログ）の上限・切り詰め・失敗分類をチェックリストで突き合わせる。
3. 例外分類はメッセージ文字列でなく型で行い、実境界（subprocess timeout 等）からの E2E 結線テストを1本付ける。
4. 境界で外部入力を例外に包むときは `{exc}` 連結を避け、固定文言＋`from exc` を標準形にする（生値非エコーのチェックリスト化）。
5. 派生ファイル（chunk）は ID だけでなく内容の完全一致を照合する。
6. 残余 [提案] は次回 small hardening 候補に残す: 実 opencode CLI での deny 実効性・設定優先順位の手動確認、`run_cli` の公開既定 `env=None` の見直し、stdout のサイズ上限付き捕捉、固定名 `.tmp` / `work/opencode.json` の symlink 硬化、CLI 封じ込めの symlink/junction テスト、24 KiB ちょうど境界のテスト、`add_pending` の `max_items` 拒否テスト等。
