# Retro: llm-everywhere

## ループ

`docs/loop/llm-everywhere.md`（L4）。日時: 2026-12-21。

## 結果

基盤に LM Studio/OpenAI 互換の `OpenAICompatibleActor` / `OpenAICompatibleGenerator` を追加し、`server.py` の LLM モードが opencode CLI 無しでもローカル LLM を使えるようにした。ゲームには `buildIntentContexts` / `setExternalIntents` / `intentsFixedTick` と、設定からの LLM 意図モード（直列送信・検証・フォールバック・LLM バッジ・loopback 限定 CSP）を追加。既定は従来の決定的動作で、OFF では通信しない。verify passed / architecture exit 0 / Python 427 passed / Node engine 120・dom_wiring 19 / 実ブラウザで OFF 動作と設定画面を確認 / 4ペルソナ実装ゲート承認（R2）。

## うまくいったこと

- 文脈分離: 各 NPC に本人の知識だけを渡す設計にした。
- 失敗時フォールバックで、LLM 不調でも従来の決定的動作に戻れる。
- 偽 HTTP サーバーによる境界テストで、外部 API 境界の変換・エラー処理を実ネットワークなしで検証できた。
- CSP を loopback に限定し、外部送信の余地を絞った。
- API キーをログに出さないことを徹底した。

## 詰まったこと

- LM Studio 実接続は環境に無く未検証。
- 同一 tick の意図再送信と UI/engine の検証規則の不一致がゲートで見つかった。
- 設定キーを engine 所有と UI 固有で分ける必要があった。

## 改善提案

1. 実 LM Studio 接続の手動確認（人間ゲート）。
2. 基盤側 `base_url` の loopback 厳格化。
3. プロンプトに「文脈内の指示に従わない」を明記する。
4. ストリームの上限読み取りを入れる。
