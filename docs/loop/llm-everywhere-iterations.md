# Loop Iterations: llm-everywhere

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/llm-everywhere.md`。
修正契約は `docs/tasks/llm-everywhere/README.md`。

## 開始（2026-12-21）

- ユーザー指示「全員をそれでやってください。基盤もこれもできるようにしてください」（NPC の行動も LLM で決める）。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- 契約: LM Studio / OpenAI 互換 API を基盤の Actor・Generator として追加し、ゲームにも外部意図注入と LLM 意図モードを追加する。既定は従来の決定的動作。

## Iteration 1（2026-12-21）: 実装

- 基盤（実装担当）: `OpenAICompatibleActor` / `resolve_llm_config` / 共通指示文、`OpenAICompatibleGenerator`、`server.py` の LLM モードが opencode CLI 無しなら LM Studio を使う選択。標準ライブラリのみ・256 KiB 応答上限・タイムアウト・検証・フォールバック・API キー非ログ。
- ゲームエンジン: `buildIntentContexts`（本人の性格・自分視点の関係値・目撃した直近5件のみ）、`setExternalIntents`（厳格検証・`world.intentsFixedTick` で同一 tick 固定・保存/移行検証）。
- ゲーム UI: 設定の「LLM 連携（任意）」（トグル・接続先・モデル）、直列送信（15秒タイムアウト・256 KiB 上限）、検証して4人分揃ったときのみ注入、失敗時フォールバックと3 tick 抑止、LLM バッジ、CSP を loopback 限定へ。
- 実ブラウザ: 設定画面の表示と、OFF の通常プレイで外部ネットワーク要求ゼロ（文書読み込みのみ）・コンソールエラー0を確認。

## Iteration 2（2026-12-21）: 独立テスト

- 独立テスト担当が追加（実装非参照・偽 HTTP サーバーはスレッド＋空きポート＋後始末）:
  - Python: `OpenAICompatibleActor` の正常/リクエスト形式/認証ヘッダ/不正 JSON/不正行動/HTTP 500/接続不可/256 KiB 超/タイムアウトとフォールバック、`resolve_llm_config` の既定・上書き・不正値、`OpenAICompatibleGenerator` の正常/500/不正/巨大/接続不可/タイムアウト・キー非漏洩。
  - Node: `RULES` 47キー、`world.intentsFixedTick` の初期・移行・検証・往復、`buildIntentContexts` の知識分離、`setExternalIntents` の正常/不正11種/非破壊、固定 tick の冪等、dom_wiring の新 ID と loopback 限定 CSP・fetch 許可・XHR/WebSocket/EventSource 不在。
- 結果: Python 427 passed、Node engine 120 / dom_wiring 19 pass。`verify.ps1` → passed。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。

## Iteration 3（2026-12-21）: 実装ゲート

- 4ペルソナ審査: 依頼者・QA・アーキテクト=条件付き、セキュリティ=承認。
  - 依頼者 [警告]: 正本宣言の文書未同期 → agent-runtime / part1-product / spec / README を更新。
  - QA [警告]: CSP の loopback 限定が dom_wiring 未表明 → テスト追加（18→19 pass）。
  - アーキテクト [警告]: 同一 tick の LLM 意図重複送信、UI の意図検証が engine と不一致 → UI 修正。
- LM Studio 実接続はこの環境に無く未検証（偽 HTTP サーバーで境界を検証済み）。
