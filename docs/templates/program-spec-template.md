---
program: <プログラム名>
status: draft / approved / done
milestones: [M0, M1, M2, M3]
panel_required: true
min_reviewers: 3
web_ui_gate: false
acceptance_gate: true
created: YYYY-MM-DD
---

# Program Spec: <プログラム名>

長期・複数マイルストーンにまたがる自律開発の全体計画書（Phase 0 環境プローブ・R0 適用範囲・M0〜M3 出口ゲート・3 者独立パネル契約）を定義する雛形です。

> **開始条件**: 人間が `status: approved` に変更するまで実装に入らない。後半マイルストーンでも独立パネル審査と出口機械ゲート（`check-milestone-gate.ps1`）を省略しない。

## 1. Phase 0 環境プローブ結果

| 項目 | 確認結果 | 制約・代替手段 |
|---|---|---|
| 言語・ビルドツール | （例: cargo 1.x / python 3.13 / node 22） | （例: `--offline` 必須、外部クレート不可） |
| テスト・ブラウザ検証 | （例: `pytest` / `node --check` / Playwright 有無） | |
| 外部サービス境界 | （例: ローカル LLM / DB / モック代替の切り分け） | |

## 2. R0 適用範囲と未検証事項の宣言

| 機能・要素 | 検証方式（実機 / モック） | 未検証事項・読み替え禁止 |
|---|---|---|
| （例: LLM 呼び出し） | （例: モック / ローカル SLM） | モック成功を実機本番完了と読み替えない |
| （例: Web UI・チャット） | （例: `web-ui=on` + 実画面確認） | API 200 応答を UI 検証済みと読み替えない |

## 3. マイルストーン定義（M0〜M3）

| ID | 範囲 | 出口の受け入れ条件（GWT / 検証コマンド） | 必須ゲート |
|---|---|---|---|
| **M0** | Walking Skeleton（最小骨格） | ビルド＋最小疎通テスト通過 | `verify.ps1` + 3者パネル |
| **M1** | コアエンジン（Pure Logic） | 境界テスト全通過 | `acceptance=on` + 3者パネル |
| **M2** | 実連携（DB / SLM / プラグイン） | 実連携テスト＋異常系確認 | `acceptance=on` + 3者パネル |
| **M3** | UI / チャット実用統合 | インライン JS 構文エラー 0＋起動スクリプト実導線＋チャット機能連携 | `acceptance=on` + `web-ui=on` + 3者パネル |

## 4. 独立パネル審査契約

- 各マイルストーン出口で最低 3 者（例: `architecture-reviewer` / `spec-fidelity` / `qa-ui`）が相互非開示で独立審査する。
- 全員 `OK`（`evidence` 必須）で通過。`要修正` 時は修正後に最大 2 回まで再評価し、合意しない項目は保留（deferred）として記録する。
- 証拠は JSON で保存し、`tools/agent/check-milestone-gate.ps1` で機械検証する。
