# scenario-engine（検証）

事前生成したシナリオ候補プール＋決定的シミュレーション＋選択/演出LLM層を分離し、複数のゲームで再利用できるシナリオ生成基盤を作るプロジェクト。数値更新は候補の effects をプログラムで適用し、LLM には選択と台詞の微調整だけを担わせる（bounded autonomy）。

## 現状

- 役を演じるLLMによる生成と、SLMによる選択（最初の小さな例）: 役ごとに別のLLMが演じて物語を何度も回し、分類した候補からゲーム中のSLMが番号だけを選ぶ。3役・1場面の例をブラウザで遊べる（`sample_game/classroom/`）。正本は `docs/spec/roleplay-engine.md`。
- 遊べる見本（`sample_game/knock/`）: オリジナルの謎解き「零時のノック」。同じ夜をくり返し、宿の人の行動をSLMが選ぶ。プレイヤーがいない場所の出来事は、物音、残った跡、人の話でだけ伝わる。`dist/knock.html` をブラウザで開くと遊べる。遊び方と作り方は `sample_game/knock/README.md`。
- 1週間の物語を遊んで読めるゲーム（旧版。`sample_game/week/`）: 主人公の行動は人が、ほかの4人の行動はSLMが選ぶ。試合は「鉄屑の逃走経路」の3D戦闘で戦い、決勝の勝敗で結末が変わる。遊び方は `sample_game/week/README.md`。
- エージェント開発ハーネスを `agent-setup-library`（structure.json v100）から配置済み（SDDフェーズ・rules・verify/review・eval・loop/long-run/swarm 等）。
- 仕様は `docs/spec/scenario-engine.md`（draft、人の承認待ち）。
- M1-core 完了: 候補プール・条件評価・選択ポリシー（`src/scenario_engine/pool/`、`src/scenario_engine/selection/`。`docs/tasks/m1-core/`）。
- M2 完了: ストーリービート層（共通シーン→日常→特別シーン→エンディング。`src/scenario_engine/story/`、`WorldSimulator` 統合。`docs/spec/story-layer.md`、`docs/tasks/story-layer/`）。
- 候補プールの WorldSimulator 統合を実装: ペア文脈での絞り込み→選択→effects→pending。状態は snapshot/保存に統合（`docs/spec/pool-integration.md`、`docs/tasks/pool-integration/`）。
- 自律ループは `docs/loop/` 配下（`scenario-engine.md`、`m2-hardening.md`、`pool-integration.md`、`generation-pipeline.md`、`generation-hardening.md`、`part1-sample-game.md`、`sample-game-hardening.md`、`residual-hardening.md`、`sample-game-review-fixes.md`）。L4 運用はユーザー指示による（`allow_*` は全 false）。
- 1部シナリオ磨き上げ（polish ロードマップ M1〜M15）: 台詞データ33場面、帯域表・時間帯タグ・片思い/群像の場面群、c スロット、フラグDAG 検査。golden は M1〜M15 期間中不変。記録は `docs/tasks/scenario-polish/`。最新 verify は 943 passed。
- generation-pipeline 実装完了: オフライン生成パイプライン（列挙・生成・検証・意味チェック・承認ストア・人の操作 CLI・独立テスト。`src/scenario_engine/generation/`、`scripts/generation_cli.py`、`tests/test_generation.py`。仕様 `docs/spec/generation-pipeline.md`、設計 `docs/design/generation-pipeline.md`、タスク `docs/tasks/generation-pipeline/`）。数値は LLM に決めさせず専用の effect table からプログラムが合成し、自動入庫はしない。
- 1部 日本一編 サンプルゲーム実装（旧版。新しいものは `sample_game/knock/`）: scenario-engine の1部データ（33場面・16 Beat・5キャラ）を export し、単一HTMLで遊べる「鉄屑の戦記 第1部 日本一編」（`sample_game/part1_japan1/dist/part1_japan1.html`）を作成。日常行動・NPC自律配置・フィールド会話・ストーリービート・関係値/フラグ・決勝ミニゲーム・勝敗エンディング・セーブを実行時LLMなしで提供。仕様 `docs/spec/part1-sample-game.md`、設計 `docs/design/part1-sample-game.md`、説明 `sample_game/part1_japan1/README.md`。

## 組み込み先ゲーム基盤

既存TSメカ戦闘ゲーム「鉄屑の逃走経路 / 鉄屑の戦記」フォルダを第一弾の組み込み先とする（詳細: `docs/design/game-integration.md`）。戦闘は既存 `BattleModePlugin` 群を流用し、全体を6部サーガ（1日本一 → 2世界一 → 3防衛 → 4火星テラフォーミング → 5群雄割拠 → 6世紀末）として繋ぎ、合間にフィールド移動＋会話パートを挟む。ゲーム実行時にLLMは呼ばず、本基盤はオフライン生成・検証・exportを担う。

## アーキテクチャ

| 層 | 役割 | LLM |
|---|---|---|
| domain（シミュレーション） | 時間・位置・関係値・発火条件 | 使わない |
| pool（候補プール） | 事前生成候補の保存・タグ・絞り込み・状態 | オフライン生成のみ |
| selection（選択） | 候補選択（重み付き乱数／LLM セレクタ） | 限定的 |
| story（ストーリービート） | 共通シーン・特別シーン・エンディングの判定と状態 | 使わない |
| world（シミュレータ） | 時間進行・遭遇・記憶・pool/story の接続 | 使わない（LLM役は任意） |
| infrastructure | LLM クライアント・保存形式（JSON→SQLite） | — |
| roleplay | 役ごとのLLMが演じて物語を回し、分類済みの候補集を作る | オフラインで使う |
| `runtime/`（JavaScript） | 自由入力の対応づけ、候補の絞り込み、SLMによる選択、関係の更新 | 番号の選択だけ |
| generation | オフライン生成パイプライン（列挙・生成・検証・意味チェック・承認ストア） | オフラインで使う（実行時は呼ばない） |

依存方向の宣言は `docs/architecture-rules.json`。

## ドキュメントマップ

- 仕様: `docs/spec/scenario-engine.md`
- 役を演じる生成とSLMの選択 仕様 / 例の遊び方と作り方: `docs/spec/roleplay-engine.md` / `sample_game/classroom/README.md`、`sample_game/knock/README.md`、`sample_game/week/README.md`
- 試した結果の記録: `docs/experiments/`（1週間の物語の結末と6周の全文、「零時のノック」の遊び手レビュー）
- ストーリービート層 仕様 / 設計 / タスク: `docs/spec/story-layer.md` / `docs/design/story-layer.md` / `docs/tasks/story-layer/`
- 候補プール統合 仕様 / 設計 / タスク: `docs/spec/pool-integration.md` / `docs/design/pool-integration.md` / `docs/tasks/pool-integration/`
- オフライン生成パイプライン 仕様 / 設計 / タスク / CLI: `docs/spec/generation-pipeline.md` / `docs/design/generation-pipeline.md` / `docs/tasks/generation-pipeline/` / `scripts/generation_cli.py`
- 1部 日本一編 サンプルゲーム 仕様 / 設計 / タスク / 遊び方: `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md` / `docs/tasks/part1-sample-game/` / `sample_game/part1_japan1/README.md`（単一HTML: `sample_game/part1_japan1/dist/part1_japan1.html`）
- 1部シナリオ磨き上げ: `docs/tasks/scenario-polish/roadmap.md`（M1〜M15）・`iterations.md`（実施）・`decisions.md`（協議）・`loop-log.md`（回転ログ）
- 1部ゲーム接続: `docs/tasks/part1-game-integration/README.md`
- デモ: `scripts/story_demo.py`、`scripts/pool_demo.py`、golden: `tests/fixtures/golden_pool_none.json`
- ゲーム統合設計: `docs/design/game-integration.md`
- 6部構成の流れ: `docs/design/saga-flow.md`
- 世界系構想: `docs/design/world-foundation-concept.md`
- エージェント実行モデル: `docs/design/agent-runtime.md`
- UI演出: `docs/design/ui-interaction.md`
- 用語集: `docs/glossary.md`
- ループ仕様・記録: `docs/loop/`
- 認識合わせの進め方（共有ホワイトボード）: `.agents/skills/alignment-whiteboard/SKILL.md`
- 作業契約: `AGENTS.md`（詳細ルールは `.agents/rules/`）

## 検証プロトタイプ（世界系シミュレーションUI）

キャラ設定を任意に変更し、NPC自律行動とプレイヤー自動役の進行を眺める検証用UI。

```powershell
python scripts/run_ui.py --port 8765   # http://127.0.0.1:8765/
python scripts/demo_run.py --ticks 12 --seed 42   # CLIで1ラン生成して保存
```

- パラメータ軸は自由入力で無制限に追加・削除できる（有効な軸は1個以上が条件）。
- 記憶はキャラごとに分離され、UIのPOV表示とLLM役への文脈は本人が知っていることだけに限定される。
- ランは `data/runs/` にJSONとMarkdownシナリオ（POV付き）で保存される。
- `opencode` CLI が利用できる環境では、行動選択役をLLM化できる（`src/scenario_engine/world/actors.py` の OpenCodeCLIActor、既定はテンプレート役）。

## 検証

```powershell
powershell -File tools/agent/verify.ps1
python -m pytest -q
python scripts/story_demo.py
python scripts/pool_demo.py
python -m pytest tests/test_generation.py -q
python scripts/export_part1_sample_game.py
python scripts/build_part1_sample_game.py
node --test sample_game/part1_japan1/tests/engine.test.cjs
powershell -File tools/agent/review-architecture.ps1 -FailOn warning
python scripts/generation_cli.py --help
# 実 LLM を呼ばない生成確認（--generator template は意味チェック常に OFF。--seed / --max-requests 必須）
python scripts/generation_cli.py generate --pack <pack.json> --effects <effects.json> --seed 42 --max-requests 4 --generator template
```

## 未決・承認待ち

- spec の承認（`docs/spec/scenario-engine.md`、U-001〜U-004 参照）
- `.venv` の作成と開発依存（pytest/ruff/mypy）のインストール承認（現在はグローバル環境で暫定検証）
