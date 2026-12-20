# Tasks: 1部 日本一編 サンプルゲーム（part1-sample-game）

- spec: `docs/spec/part1-sample-game.md`
- design: `docs/design/part1-sample-game.md`
- 目的: scenario-engine の1部データを export し、単一HTMLで遊べるサンプルゲーム「鉄屑の戦記 第1部 日本一編」を作成する。

| ID | 内容 | 状態 |
|---|---|---|
| T1 | Python export / build（`sample_game_export.py`、`scripts/export_part1_sample_game.py`、`scripts/build_part1_sample_game.py`、`game_data.js`） | done |
| T2 | ゲームエンジン（`sample_game/part1_japan1/src/engine.js`、純関数・save/load・story/fieldTalk/finalBattle） | done |
| T3 | UI / CSS / HTML（`main.js`、`styles.css`、`index.html`、単一HTMLビルド、タイトル・会話・行動・ミニゲーム・エンディング） | done |
| T4 | 独立テスト（Python export/build、Node engine tests、verify 統合） | done |
| T5 | ブラウザ実操作検証・ドキュメント・git 履歴 | done |

- 実装とテストは別サブエージェント。テストは実装を読まず spec/design と `game_data.js` の契約から書く。
