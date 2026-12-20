---
name: long-run
description: 長期・複数マイルストーンにまたがる自律開発（UI・チャット・実機検証込み）を既存 SDD/loop の上位ラッパーとして運用する。 通常の単発実装・対話開発では発火せず、「長期自律で」「マイルストーン自走」「UIまで通しで進めて」等の明示依頼時のみ発火する。 Do not use for single-milestone interactive coding, quick bug fixes, or normal specify/design/tasks/implement requests.
metadata:
  triggers:
    - 長期自律で
    - マイルストーン自走
    - UIまで通しで進めて
---

# long-run: 長期・複数マイルストーン自律オーケストレーション

## 目的

1 マイルストーン単位の対話・`loop` では抜け落ちやすい **「後半マイルストーンでのレビュー省略」「API 疎通を UI 完了と誤認」「ゴール縮退（素通し実装）」** を防ぎつつ、既存の `phases/*` や `loop` を置き換えずに上位ラッパーとして長期自律開発を完走させる。

## 発火・開始の二重ロック

- 通常の単発依頼（「specして」「実装して」「ループ開始」「バグ直して」）では **絶対に使用しない**。
- **`docs/loop/<name>-program.md`（`program-spec-template.md` から作成）が人間によって `status: approved` になるまで実装を開始しない**。

## 追加リソース

- **Phase 0・R0 確証度表・パネル JSON スキーマ・UI 実機チェック**: [references/milestone-protocol.md](references/milestone-protocol.md)

## 手順

### 1. Phase 0: 環境プローブとプログラム計画
1. ツールチェーン・オフライン可否・実機/モック境界（例: 実ブラウザ有無、ローカル LLM 有無、外部クレート取得可否）を実コマンドで確認する。
2. `docs/templates/program-spec-template.md` から `docs/loop/<name>-program.md` を作成し、マイルストーン分割（例: `M0` 骨格 → `M1` コア → `M2` 実連携 → `M3` UI/チャット実用）・各出口の受け入れ条件・未検証境界を明記する。
3. **人間承認待ち**: `status: approved` を得るまで次へ進まない。

### 2. マイルストーン反復ループ（`M0` → `Mn`）
各マイルストーン `M` ごとに以下を順番に実行する（**後半マイルストーンでも手順を省略しない**）：
1. **受け入れ定義**: `specify` / `atdd` / `design` / `tasks`（既存フェーズスキルをそのまま呼び出す）で対象マイルストーンのタスクと受け入れ条件を確定する。
2. **実装ループ**: `implement` または既存の `loop`（`loop-runner.ps1`）でタスクを消化する。
3. **独立パネル審査（省略禁止）**: マイルストーン完了時に最低 3 者の独立レビュアー（`reviewer` / `spec-fidelity` / `risk-qa` 等、相互非開示・全員 OK・最大 2 回再評価）を立て、証拠 JSON（`<panel>.json`）を記録する。サブエージェント分離可能な環境では `separated_review: true` を優先する（`-RequireSeparatedReview` で強制可能）。
4. **出口機械ゲート（必須）**:
   - プラグインポリシー有効化先は **`docs/verify-policies.json`**（`docs/templates/verify-policies-template.json` をコピーして対象プラグイン `acceptance` / `web-ui` のみ `on` に変更。`.agent-setup/verify-policies.json` は作らない）、検証コマンド設定先は **`.agent-setup/config.json`**（`verification.acceptanceCommand` / `verification.uiSmokeCommand`）を使用する。
   ```powershell
   powershell -File tools/agent/check-milestone-gate.ps1 `
     -Milestone M3 -PanelEvidence docs/loop/m3-panel.json -RequireAcceptance -RequireWebUI -RequireReadme
   ```
   - `exit 0` を得るまで次のマイルストーンへ進まない。

### 3. R0 誠実性規約（報告の禁止事項）
- モック検証の成功を「実機/本番完了」と読み替えない。
- API エンドポイントの HTTP 200 応答を「UI 実機確認済み」と読み替えない（`web-ui` プラグイン有効化＋実画面/JS 構文通過を必須とする）。
- 未検証・未達事項はサマリの「未検証・残件」節へ明記する。

## 前提条件

- 要 `harness-check-milestone-gate` パック（配布先 `tools/agent/check-milestone-gate.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-verify` パック（配布先 `tools/agent/verify.ps1`）。未導入時は配布漏れ（init-project で再配布）。
