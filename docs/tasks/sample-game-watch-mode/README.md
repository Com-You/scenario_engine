# Tasks: sample-game-watch-mode

- ループ: `docs/loop/sample-game-watch-mode.md`（L4）
- 正本: `docs/spec/part1-sample-game.md`（AC-G35 追加）/ `docs/design/part1-sample-game.md`

## ウォッチモードの契約

- タイトルに「眺める」（`#btn-watch`）を追加。押すと新規ゲームを開始し `#app[data-watch="on"]` にする。
- 自動進行: `resolveTick` / 会話 / 試合 / 決断を自動で進める。
  - 会話: 全文表示 600ms 後に次へ（速度 1x。2x は半分）。章カードも自動で閉じる。
  - 決断: 選択肢の先頭を自動選択（内容は game_content の options 順）。
  - 自由行動: 同席 NPC がいれば交流、いなければ体力 30 未満なら休む、それ以外は練習（素振り）。
  - 試合: 作戦は attack、各ラウンドの精度は `hash(seed, tick, "watch", round) % 36 + 60`（60〜95）で自動。
  - エンディング: 8 秒表示後、新しい周（seed+1）を自動開始してループする。
- 操作: `#btn-watch-pause`（一時停止/再開、`aria-pressed`）、`#btn-watch-speed`（1x/2x）、`#btn-watch-exit`（タイトルへ）。
- 手動操作・既存フロー・エンジン挙動は不変。`prefers-reduced-motion` では待ち時間を短縮してもよいが機能は維持。
- 外部通信・eval なし。数値は `RULES` 参照。

## 状態

| ID | 内容 | 状態 |
|---|---|---|
| 701 | ウォッチモードの実装（自動進行・速度・一時停止・ループ・終了） | done |
| 702 | dom_wiring の新規 ID 監査と spec/design 同期 | in_progress |
| 703 | 実ブラウザでの起動・進行確認（スクリーンショット） | done |
| 704 | verify / architecture / 実装ゲート / 記録 | in_progress |
