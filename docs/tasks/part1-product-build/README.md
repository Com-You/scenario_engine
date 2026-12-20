# Tasks: part1-product-build

- ループ: `docs/loop/part1-product-build.md`（L4）
- 正本: `docs/spec/part1-product.md` / `docs/design/part1-product.md`
- 制約: 基盤 `src/scenario_engine/{domain,pool,selection,story,world,generation}` と `data/*.json` は変更しない。単一HTML・実行時LLMなし・外部アセットなし・依存追加なし。

## 実装の分担（ファイル所有権）

| ID | 担当 | 所有ファイル | 内容 |
|---|---|---|---|
| W1 | エンジン | `sample_game/part1_japan1/src/engine.js` | v3: ctx 規約、state v3、world tick（移動・オフスクリーン・witness/knowMask・噂・ドラマ・arc・mood）、resolveEnding、NG+、メタ/設定 parse、スロット、日記/噂/話題、既存機能の維持 |
| W2 | コア・コンテンツ | `sample_game/part1_japan1/src/game_content.js` | 既存キー維持＋`topics` / `matchDrama` / `ui.endingOutcome` / `extraScenes`（20+） |
| W3 | キャスト・コンテンツ | `sample_game/part1_japan1/src/game_cast.js` | NPC 4人の goal/worry/secret/bio/schedule/arc3段/worldEvents 6+/spotlights/hiddenLines |
| W4 | エンディング・コンテンツ | `sample_game/part1_japan1/src/game_endings.js` | registry 18+、cards 16+、galleryHints、vignettes 8 |
| W5 | UI | `sample_game/part1_japan1/index.html` / `src/main.js` / `src/styles.css` | 舞台の表情・立ち位置・関係マップ・キャラ詳細・日記/噂・ギャラリー・設定・バックログ・エンディング演出・試合演出・効果音・モバイルタブ・キーボード・a11y |
| W6 | Python | `src/scenario_engine/sample_game_export.py`、`scripts/export_part1_sample_game.py`、`scripts/build_part1_sample_game.py` | 7資産インライン化（content/cast/endings）、終了タグ・外部参照検証の維持 |
| W7 | 独立テスト | `tests/test_sample_game_export.py`、`tests/test_part1_sample_game_engine.py`、`sample_game/part1_japan1/tests/*.test.cjs` | AC-P1〜P11 の表明（engine 92・world 3・dom_wiring 15・export 60） |
| W8 | 検証・記録 | `dist/` 再生成、ブラウザ確認、ゲート、Retro、cost、コミット | 進行役（実装ゲート4ペルソナ承認・verify 924 passed・architecture exit 0） |

- W1 の API とイベント型が W2〜W5 の契約。design を正本とし、担当間で勝手にシグネチャを変えない。
- W2〜W4 は並行執筆可（ファイルが分かれている）。W5 は W1 の API に依存するため契約ベースで並行実装し、結合は進行役。
- テストは実装を読まずに spec/design から書く（W7）。
