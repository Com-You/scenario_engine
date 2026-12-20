# Milestone Protocol（long-run 詳細規約）

## 1. Phase 0 環境プローブ項目

- 言語ツールチェーン（`cargo`, `python`, `uv`, `node`, `dotnet`, `go` 等）のバージョンとオフライン可否
- テストランナー・ブラウザ検証ツール（`node --check`, Playwright 等）の有無
- 外部サービス境界（ローカル LLM / DB / モック代替の切り分け）

## 2. 独立パネル証拠 JSON スキーマ（`check-milestone-gate.ps1` 入力）

```json
{
  "milestone": "M3",
  "separated_review": true,
  "reviewers": [
    {
      "role": "architecture-reviewer",
      "verdict": "OK",
      "evidence": "src/ui.rs:500-515 確認済み。cargo test --offline 65 passed"
    },
    {
      "role": "spec-fidelity",
      "verdict": "OK",
      "evidence": "chat タブから /api/run 連携を確認"
    },
    {
      "role": "ui-qa",
      "verdict": "OK",
      "evidence": "verify.ps1 -SetPlugin web-ui=on,acceptance=on exit 0"
    }
  ]
}
```

- サブエージェント分離が不可の環境では `separated_review: false` とし、各 `evidence` に `ファイル:行` または実測テスト結果を必ず記載する。
- 同文脈自己レビューでの見逃し防止チェック:
  - プレースホルダ・破棄変数（例: `let _ = stored;`、TODO 放置）による未実装素通しがないこと
  - 新マイルストーンで追加した機能に対応するテスト件数が実増していること
  - DB WAL 等は `:memory:` だけでなく実ファイル DB でも動作・PRAGMA を検証すること
- 再評価は最大 2 回までとし、合意しない項目は保留（deferred）として記録する。

## 3. UI / チャットマイルストーン出口チェックリスト

- HTML インライン `<script>` に構文エラーが無い（`docs/verify-policies.json` で `web-ui=on` を有効化して通過。`.agent-setup/verify-policies.json` ではない点に注意）
- 起動スクリプト（`.bat` / `.sh`）の引数不足（例: `--slm` 漏れ）が無い
- チャット機能は単なる LLM 素通しではなく、対象システムの機能呼び出しに接続されている
- `summary.md` や `docs/` に古い世代の記述矛盾や予期しない異言語文字が混入していない
- ルート `README.md`（概要・起動手順・R0 未検証境界）が整備されている（最終マイルストーンでは `check-milestone-gate.ps1 -RequireReadme` で機械検証可）
