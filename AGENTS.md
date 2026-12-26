# AIエージェント作業ルール

このファイルは全対応エージェント共通の**作業契約の正本**です。詳細手順は下記の rules 索引と skills を参照する。

## 最重要ルール(常に適用)
1. 検証してから報告する:変更後は `tools/agent/verify.ps1` を実行し、失敗したまま完了報告しない。
2. 秘密情報をコード・ログ・コミットに出力しない。外部入力は境界で検証する。
3. コミット・push はユーザーから指示されたときのみ行う。
4. 要件が曖昧なら推測で実装せず質問する。
5. UI を変更したら、実際のクリック・入力で動作確認してから完了報告する(結線漏れは内部関数テストでは検出できない)。

## Boundaries
- **Never**: `.env`・資格情報・秘密をコミット/ログ出力しない。生成物や lockfile を無断で大きく書き換えない（必要なら先に確認）。
- **Ask first**: 依存の追加、大規模リファクタ、コミット/push、仕様の確定。

## プロジェクト概要
- 名称: scenario-engine（作業名。フォルダ名「検証」）
- 目的: 事前生成したシナリオ候補プール＋決定的シミュレーション＋選択/演出LLM層を分離し、複数のゲームで再利用できるシナリオ生成基盤を作る。数値更新はプログラム（候補の effects 適用）で行い、LLM に数値を決めさせない。実行時の自律範囲は bounded autonomy に限定する（仕様: `docs/spec/scenario-engine.md`、開発順序は同 §開発順序）。

## 方式の不変条件（spec draft。詳細は spec/design が正）
1. シミュレーション層（時間・位置・関係値・発火条件）は LLM を使わない。
2. 候補の絞り込み（条件・クールダウン・使用済み）はプログラムで行い 5〜10 件に減らす。LLM に任せない。
3. 選択モデル（ゲーム実行時はSLM）は `{id, reason}` または `{id: null}`（「どれも合わない」）の JSON のみ返す。数値は返さない。
4. effects の適用と関係値の clamp はプログラムが行う。
5. 演出で書き換えてよいのは口調と過去への言及のみ。候補の結果（告白した等）は変えない。
6. 記憶は全履歴を渡さず「キャラ別要約＋直近数件＋関係値」の3層にする。
7. 候補が尽きた場合の新規生成は保留キューに入れ、人の確認後にプールへ追加する（実行時自動追加しない）。
8. 組み込み先はTS基盤「鉄屑の逃走経路」フォルダ（詳細: `docs/design/game-integration.md`）。戦闘は既存 BattleModePlugin を流用し新規戦闘は作らない。ゲーム実行時に文章を生成するLLMは呼ばず、選択は絞り込み＋SLM（番号だけを返す。使えないときは乱数）、本基盤はオフライン生成・検証・exportを担う。
9. 事前生成は、役ごとに別のLLMが演じて物語を何度も回し、発言・行動の1件ずつに分類の札を付ける。別々の周の候補を混ぜてよいが、場面・関係・直前の行動の札が合うものだけを使う（正本: `docs/spec/roleplay-engine.md`）。

## 技術スタック
| レイヤー | 採用技術 |
|---|---|
| 言語 | Python 3.13（標準ライブラリ中心。依存追加は承認制） |
| 本体 | Python CLI シミュレータ（`src/scenario_engine/`、LLM なしから段階導入。Unity/Godot 連携は後段アダプタ） |
| 候補プール保存 | JSON（初期）→ SQLite（候補増大時） |
| LLM | 選択・演出・要約・オフライン生成のみ。モデル選定は spec の未決事項 |
| テスト | pytest + ruff + mypy（`tools/agent/verify.ps1` 経由） |

## 検証コマンド
| 目的 | コマンド |
|---|---|
| lint + 型 + テスト一括 | `powershell -File tools/agent/verify.ps1`（Linux/macOS+pwsh は `pwsh -File tools/agent/verify.ps1`。既定はテスト必須。lint だけ・`[UNKNOWN]` は失敗） |
| 個別テスト | `python -m pytest -q` |

## 開発サイクル(SDDフロー)
本テンプレは SDD（phases / skills）前提である。作業は次のフェーズで進める。各フェーズの詳細手順は skills を参照すること。
1. **specify**: 要件ヒアリング → `docs/spec/<機能>.md`(draft → approved)
2. **design**: 設計書 `docs/design/<機能>.md` + ADR(draft → approved)
3. **tasks**: タスク分解 → `docs/tasks/<機能>/`(チケット代わり)
4. **implement**: タスク消化ループ。**1回転 = 小変更 → verify → レビュー([重大]ゼロ) → 文書完成基準クリア → done**。この回転を欠いたまま次タスクへ進まない。
5. **review**: 差分レビュー(指摘は [重大]/[警告]/[提案] 付き)。implement中の各回転レビューを包括確認。
6. **release**: リリースノート・バージョニング
7. **debug**(任意): 根本原因デバッグ(再現 → 証拠 → 仮説検証 → 修正)。バグ・テスト失敗・予期しない動作の調査時に使用

**ゲート規則**: spec/design のステータスが approved になる前に、後続フェーズへ進まない。
**反復規則**: 各フェーズは出口ゲート(approved / done / [重大]ゼロ 等)を満たすまで**内部反復する**。反復・差し戻しは異常ではなく標準動作と捉え、ゲート未達のまま次フェーズへ進むことを禁止する。

## 詳細ルール(状況に応じて参照)
<!-- setup: 採用した rules だけを列挙する。rules-core は常時。言語・境界・契約・rule-authoring 新規は確認ターンで Yes のもののみ追記。未採用は書かない。 -->
- .agents/rules/coding-style.md: コードを書くとき
- .agents/rules/git-workflow.md: コミット・ブランチ操作するとき
- .agents/rules/testing-policy.md: テストを書く・実行するとき
- .agents/rules/testing-detection-power.md: テストの検知力を点検するとき
- .agents/rules/security.md: 常時(特に外部入力・認証・設定ファイル)
- .agents/rules/env-pitfalls.md: 環境・ツールチェーン固有の落とし穴に触れるとき
- .agents/rules/docs-ssot-placement.md: ドキュメントの正本配置・更新要否を判断するとき
- .agents/rules/python.md: Python コードを書くとき
- .agents/rules/python-venv-discipline.md: 仮想環境・依存を触るとき（.venv 整備と pip install はユーザー承認後）
- .agents/rules/architecture-boundaries.md: 層境界（シミュレーション/候補プール/選択・演出/記憶）を変えるとき
- .agents/rules/decision-records.md: ADR・未決事項を扱うとき
- .agents/rules/edit-format-discipline.md: 編集→整形の順序を守るとき
- .agents/rules/ruff-touched-files-only.md: ruff を触ったファイルのみに適用するとき


## 用語集
docs/templates/glossary-template.md をコピーして `docs/glossary.md` を作成し、ドメイン固有名詞の定義として参照・更新すること。

## ナレッジ蓄積
- ユーザーとの質疑で確定した技術知見・判断は、`docs/templates/note-template.md` の書式で `docs/notes/<YYYY-MM-DD>_<トピック名>.md` として記録する。明示起動は「ナレッジ記録」(skills/knowledge 参照)。
- **notes は気づき・落とし穴・方針専用**。E2E / verify / テストの生ログや PASS/FAIL 表は置かない(証跡はタスクメモ・スクリプト JSON・CI ログ)。検証から得た教訓だけを note-template で残す。
- 重要な設計判断は ADR(`docs/templates/adr-template.md` → `docs/decisions/`)として残す。
- 実験(学習・評価)の結果は `docs/experiments/` に記録する。
- 他プロジェクトでも通用する教訓が蓄積されたら、マスターの `import-knowledge/` へ書き出し(manifest + check-import-batch)→ library-incorporate で還流する。

## ドキュメント完成基準(各フェーズ完了時に必ず確認)
1. **README**: 概要 / アーキテクチャ / 進捗状況 / ドキュメントマップが最新か
2. **全体設計書**(例: docs/design/system_architecture.md): システムレベルの変更を反映したか
3. **機能文書**: spec / design / tasks が実装と一致しているか(陳腐化していないか)
4. **用語集・ナレッジ**: docs/glossary.md と docs/notes/ に新用語・**知見**(実行ログではない)を反映したか

機械点検(任意・トークン節約):
- 鮮度: `powershell -File tools/agent/check-doc-freshness.ps1` → `docs/.doc-freshness.json`
- 削除候補: `powershell -File tools/agent/check-doc-cleanup.ps1` → JSON。承認後は同スクリプト `-Apply`(high+safe-delete のみ。手動 Delete しない)

不備があれば完了報告しない。ループモード時は loop スキルのフェーズDがこの基準を検査する。
