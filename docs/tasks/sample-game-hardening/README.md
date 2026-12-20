# Tasks: sample-game-hardening

- ループ: `docs/loop/sample-game-hardening.md`（L4）
- 正本: `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md`
- 出所: `docs/loop/part1-sample-game-retro.md` の残余 [提案]

| ID | 内容 | 状態 |
|---|---|---|
| 301 | `engine.RULES` を公開し、engine 内部と `main.js` の表示・disabled 判定を RULES 参照へ一本化 | done |
| 302 | プロトコル相対の外部参照検出、`load_part1_story` の 1 MiB・BOM・NaN・過深ネスト検証 | done |
| 303 | `docs/architecture-rules.json` に `sample-game-export-isolation`（既存層 → sample_game_export 禁止）を追加 | done |
| 304 | 独立テスト: RULES 契約と挙動一致、UI 数値複製なし、DOM 結線の静的監査、Python 境界・層宣言 | done |
| 305 | verify / architecture / 実ブラウザ回帰 / ペルソナ実装ゲート / 記録 | done |

- ブラウザ実操作の verify 自動化（playwright 等）は依存追加が人間ゲートのため未実施。静的監査テスト＋実ブラウザ手動/エージェント検証で代替する（理由はループ記録）。
