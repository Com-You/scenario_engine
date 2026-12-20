# Spec: 鉄屑の戦記 第1部 日本一編 製品版

- ステータス: approved（2026-12-20 ユーザー指示「骨格じゃないで本気で製品版レベルでやってください」）
- 日付: 2026-12-20
- 関係: 基盤サンプルは `docs/spec/part1-sample-game.md`。本書と `docs/design/part1-product.md` が製品版の契約。
- ループ: `docs/loop/part1-product-build.md`（L4）

## 目的

マルチエンディングの幅と「キャラクターが生きている」と感じさせる体験を、製品版レベルまで作り込む。
scenario-engine の基盤（候補プール・条件 DSL・ストーリービート・関係値・記憶分離）を正本として利用し、
ゲーム層に18以上の到達可能なエンディング、NPC 4人の3段アーク、NPC 間の裏の物語、噂・日記、周回・ギャラリー・
設定・バックログ・複数セーブを持つ単一HTMLゲームを構築する。

## スコープ

1. エンジン v3: world tick（NPC 移動・オフスクリーン出来事・knowMask の噂・非対称ドラマ・arc・章の空気）、
   エンディング解決、NG+、meta/settings、複数セーブ、既読、日記/噂/話題の導出。
2. コンテンツ: コア＋キャスト＋エンディングの3ファイル。18+ エンディング、16+ 後日談カード、8 vignette、
   60+ 場面、25,000+ 字のゲーム層台詞。
3. UI: 表情・まばたき・視線・立ち位置、関係マップ、キャラ詳細、日記・噂、ギャラリー、設定、バックログ、
   段階エンディング演出、試合演出の強化、効果音、モバイルタブ、キーボード操作、reduced-motion。
4. テスト: Node（engine・world・dom_wiring）、Python（export/build）、ブラウザ実操作。
5. 文書: 本 spec / design / tasks / ループ記録 / README / 用語集。

## 非スコープ

基盤 `src/scenario_engine/{domain,pool,selection,story,world,generation}` と `data/*.json` の変更、
外部アセット・BGM 素材・ボイス・3D・実行時 LLM・依存追加。

## 受け入れ基準

| ID | シナリオ | Given | When | Then | 具体値／期待値 |
|---|---|---|---|---|---|
| AC-P1 | 世界が動く | 新規ゲーム seed=1 | resolveTick を進める | NPC が自律的に動き裏の出来事が起きる | NPC 位置は Day ごとに巡回するスケジュール配列で決定的。同一 tick の world 更新は1回だけ（冪等）。オフスクリーン出来事 ≥ 20/周、world log ≤ 80、pair クールダウン 4、効果は `applyEffect` 経由 |
| AC-P2 | 知識と噂 | 目撃者と非目撃者 | 翌 tick 以降 | 知識が分離される | `witnessMask` は同席者のみで不変、`knowMask` は噂で最大3人まで拡大。会話の話題は witness=直接・know のみ=「らしい」で区別。非目撃者が秘密を直接知らない |
| AC-P3 | キャラの内面 | アーク条件を満たす | プレイ | NPC 4人×3段のアークが進む | arcs は 0〜3（プレイヤーは対象外）、段階で人物帳の goal/worry/secret 開示と台詞 variant が変わる。裏 vignette 8本が条件で再生 |
| AC-P4 | エンディングの幅 | 状態を変える | エンディング解決 | レジストリから一意に決まる | registry ≥ 18（order 一意・必須フィールド検証）、解決順 `true > hidden > bad > character > none`、全 ID が公開 API のみの独立レシピ（条件の写経禁止）で到達可能、重複なし、回収帳の分母と一致 |
| AC-P5 | 周回 | meta.clears ≥ 1 | NG+ 開始 | 回収のみ引き継ぐ | 数値・関係値・試合結果は初期化、隠し台詞・人物帳・既読は引き継ぎ、真 ED は NG+ 限定 |
| AC-P6 | セーブ・設定 | 複数スロット・設定・既読 | 保存→再読込 | 復元される | 手動3スロット＋オート1、スロットラッパ検証、既存キー互換、256 KiB 上限、設定/メタ/既読は独立キー、不正は非破壊で既定値 |
| AC-P7 | UI 製品品質 | ゲーム中 | 実操作 | 製品として遊べる | 表情差分・まばたき・視線・話者スポット、関係マップ、キャラ詳細、日記/噂、ギャラリー、設定、バックログ、段階エンディング演出、試合演出、効果音ミュート |
| AC-P8 | モバイル・キーボード・a11y | ≤720px / キーのみ | 操作 | 完走できる | 下部タブ、44px以上、横スクロールなし、キーボードのみで完走、モーダルのフォーカストラップ/復帰、確定台詞のみ aria-live、reduced-motion で全機能 |
| AC-P9 | コンテンツ量 | データ一式 | 機械集計 | 目標を満たす | 場面（`data.scenes` + `content.extraScenes`）≥ 60、日本語文字数（3コンテンツファイルの全文字列）≥ 25,000、エンディング ≥ 18、後日談カード ≥ 16、vignette 8、topic ≥ 15、worldEvent ≥ 6/キャラ |
| AC-P10 | 非回帰・層 | 実装 | verify/architecture | 緑のまま | verify passed、architecture exit 0、基盤層と data の diff ゼロ、単一HTML外部参照なし、決定性（同一seed同一入力で deep equal） |
| AC-P11 | 実ブラウザ | dist/開発ページ | 実クリック | 動く | タイトル→開始→行動→会話→試合→決断→エンディング→ギャラリー→設定→バックログ→つづきから、コンソールエラー0、単一HTMLで起動 |

## 検証方法

- `powershell -File tools/agent/verify.ps1`
- `powershell -File tools/agent/review-architecture.ps1 -FailOn warning`
- `node --test sample_game/part1_japan1/tests/*.test.cjs`
- `python -m pytest tests/test_sample_game_export.py tests/test_part1_sample_game_engine.py -q`
- ローカル HTTP サーバー＋実ブラウザ操作
- `python scripts/export_part1_sample_game.py` / `python scripts/build_part1_sample_game.py`
