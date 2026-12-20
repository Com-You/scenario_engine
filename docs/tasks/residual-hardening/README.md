# Tasks: residual-hardening

- ループ: `docs/loop/residual-hardening.md`（L4）
- 出所: `docs/loop/generation-hardening-retro.md` / `docs/loop/sample-game-hardening-retro.md` の残余 [提案]

| ID | 内容 | 状態 |
|---|---|---|
| 401 | `run_cli` のドレイン join タイムアウトを成功扱いしない（`GeneratorError`）・明示 env 契約の docstring 注意喚起 | done |
| 402 | `load_part1_story` の `stat` 先判定 | done |
| 403 | 独立テスト: join 未完了の回帰、明示 env 非 allowlist 透過、NaN の parse_constant 経路、サイズ先判定、dom_wiring 監査拡張 | done |
| 404 | verify / architecture / ペルソナ実装ゲート / 記録 | done |

- 対象外（人間ゲート）: 実 opencode CLI での deny 実効性確認、Playwright 等のブラウザ自動化の導入、ディレクトリ symlink 硬化。
