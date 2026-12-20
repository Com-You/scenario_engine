# Loop Iterations: scenario-engine

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/scenario-engine.md`。

## Cycle 1（2026-12-16）: 台詞バリエーションと軸別変動

- 変更: `lines_variants` からランダム選択、`effects_by_axis` 対応（3軸目以降と恋愛軸を動かせる）、保存ファイル名の一意化、LLMモード時のstep上限（3tick）、プレイヤー役のUI編集と単一検証、CLIタイムアウト時のプロセスツリー終了と60秒化、サーバ状態キャッシュ（LLM実行中も応答）、UIの二重送信防止。
- 検証: pytest（test_world_sim）通過。全体の最終検証はCycle完了時に実施。
- 台詞データ拡充: サブエージェントに並行依頼中。
- ペルソナ点検: 初心者プレイヤー／シナリオ作家／品質・分離監査の3名に並行依頼中。結果はCycle 2に反映する。

## Cycle 2（2026-12-16）: ペルソナ点検（作家・初心者プレイヤー）の反映

- 台詞データ: サブエージェントが拡充（17場面、lines_variants 全場面2種、effects_by_axis 8件）。帯域を調整し、よそよそしい帯域専用場面「distant_smalltalk」（地の文含む）を追加。
- エンジン: 帯域判定を双方向の低い方に変更、同一ペア×テンプレートのクールダウン（4tick）、過去出来事の言及に台詞1行を含めて具体化、`{a_catch}`/`{b_catch}` 口癖差し込み、地の文（narrator）話者対応。
- UI: ヘッダー通知（成功/失敗/未反映の警告）、保存成功の表示、未反映変更の明示、取り込み時の確認、LLM上限表示の切替、進行中の全ボタン無効化、軸ラベル・出来事種別の日本語化、見ていない出来事の凡例、モバイル幅対応、思い出カードに閉じるボタン。

## Cycle 3（2026-12-16）: 品質・分離監査の反映

- 設定検証の厳格化: 型・範囲（0〜100の整数、bool不可）、places/slots のリスト・非空・重複なし、軸keyの空白禁止、未知キーや型不正は SettingsError に統一。直接構築でも壊れないよう __post_init__ で共通検証。
- tick の原子化: スナップショット/巻き戻し（感情・記憶・場所・乱数・使用履歴）により、失敗時は状態が半壊しない。
- 決定性: テンプレート読込をパッケージ基準パス優先に固定し、出所パスと SHA-256 を状態に記録。キャラ毎乱数をID由来シード（並び順非依存）に変更。
- 行動検証: CharacterAgent が戻り値を文脈に対して検証（設定外の場所・自分宛talk・現在地不一致はフォールバック/拒否）。talk ペア選択にも自己宛ガード。
- 共有バックエンド廃止: actor= 指定時もキャラごとに複製。単独行動の自動伝聞を廃止（同場所にいただけでは知らない）。
- サーバ: step/reset の例外をJSONエラー化、POV はキャッシュで即時応答、busy表示の同期、保存を一時ファイル経由の原子書き込みに。
- 検証: pytest 29件通過（型検証・原子性・自己宛拒否・感情の方向・決定性の台詞/場所まで一致 を含む）。実機確認: 不正設定は400で拒否、LLM 1tick 22秒・5/5成功・実行中も状態取得0.03秒以内。

## Cycle 4（2026-12-16）: 審査条件つき継続の完了ゲート

- 継続審査（サブエージェント）: 判定「条件付き継続可」。条件は (1) Cycle 4 の完了ゲート、(2) /api/state の無破壊防御、(3) LLM台詞ライターの上限と観測性。
- 役割条件（a_role/b_role）: ペアのどちらか一方の一致でよい意味に決定し、検証と文書化を実施。データ側は compliment に a_role=監督、serious_talk→keep_secret、respect_rival→celebrate_win の伏線フラグを付与。
- フラグ: スコープは世界全体・消費なしに決定（ペア単位化は未決として残す）。
- LLM台詞書き換え: 既定OFF＋LLMモードの二重ゲート、話者ごとの本人文脈のみ、行数検証、失敗時フォールバック、1tick最大6回、統計を状態と保存ランに公開。実機確認: 1tickで書き換え4/4成功・フォールバック0。
- API防御: Host/Origin検証、POSTのContent-Type検証（不正は415）、非loopbackバインドは明示フラグ必須、応答に schema_version=1 を追加（追加的・無破壊）。
- 検証: pytest 32件通過（役割・フラグ・書き換えフォールバック行列・上限と地の文不変を含む）。verify.ps1 全項目OK。

## Cycle 5（2026-12-16）: 役割専用台詞の拡充

- サブエージェントが台詞データを拡充（21場面）。監督の助言（監督役割・誓いの伏線起点を助言済みに修正）、マネージャーの世話（マネージャー役割）、試合前の誓い（助言済み→誓い）、試合後の約束（誓い→回収、恋愛軸+1）を追加。伏線連鎖は「助言→誓い→約束」と「本音→秘密」「認め合い→勝利の喜び」の3本。

## Cycle 6（2026-12-16）: フラグのペア単位化

- フラグのスコープを世界全体からペア単位に変更（その2人の場面にだけ効く）。状態・保存・書き出しにペアつきフラグとして記録。スナップショット巻き戻しにも含めた。

## Cycle 7（2026-12-16）: UI演出第3段

- 台詞の逐次表示アニメーション（行ごとに遅延）、キャラステージの気分顔文字、任意の効果音チェックボックス（既定OFF、新規出来事で小さく鳴る）。

## Cycle 8（2026-12-16）: プレイヤーペルソナ第2ラウンドの反映

- 「設定を保存して最初から」に確認ダイアログ（物語がある場合）。
- 自動再生の停止ボタンを処理中も押せるようにし、停止受付を表示。ボタンラベルに間隔を明記。
- テンプレート役時は台詞書き換えチェックを無効化し、効力を常時表示。
- 場所・時間帯の区切りをカンマ・読点・改行に対応。

## Cycle 9（2026-12-16）: 品質監査第2ラウンドの反映

- HTTP境界: POSTはOrigin必須・完全一致（null・欠落・パース不能は403）、Host欠落も403、Content-Type欠落含めapplication/jsonのみ（415）、Content-Length検証（上限1MiB）、payloadはオブジェクト必須、nはbool除外の整数検証。サーバガードの実機テストを追加。
- 原子性: snapshotをtick単位に変更（run全体ではなく1tickだけ巻き戻る）。呼び出しカウンタとバックエンド/ライター統計も巻き戻し対象に含めた。テンプレートは型スキーマ検証（effectsの型・帯域順序・台詞行の形）＋深いコピー＋正規化hashを常に記録。フォールバックテンプレートの外部汚染を防止し、cwd相対候補を撤廃（パッケージ基準固定）。
- 決定性: 初期感情・行動選択・ペア生成・同室メンバーをすべて正準順序（ID順）に統一し、キャラ順序を逆転させても同一推移になることをテストで固定。
- 知識分離: 未知バックエンド型の共有を例外で拒否し、agents指定・差し替え時にキー集合・担当ID・バックエンド重複を検証。会話の目撃者は参加者のみに限定（傍観者への自動伝聞を廃止）。
- 性能: 出来事索引（連番IDでO(1)引き）、記憶の所属判定を集合化、state_dictをtick版数でキャッシュ。設定上限（軸50・場所50・時間帯24・文字数制限）を追加。
- 検証: pytest 39件通過（サーバガード実機テスト・順序逆転・傍観者・上限・共有拒否・原子性のカウンタ巻き戻しを含む）。verify.ps1 全項目OK。

## Cycle 10（2026-12-19）: M2 ストーリービート層 開始（L4 運用）

- M1-core（候補プール・条件評価・選択ポリシー）完了: G3 承認。記録は `docs/tasks/m1-core/`。
- ユーザー指示「L4ループで各工程でペルソナレビューの追加をもって自律開発」により loop-spec を L4 へ更新（`allow_*` は全 false）し、ペルソナボードを凍結（`docs/loop/scenario-engine-board.md`、分離審査可）。
- ゴール: 大筋シナリオ（共通シーン）と動的日常を交互に進行させ、条件で特別シーン・エンディングへ分岐するストーリービート層。
- spec 起草: `docs/spec/story-layer.md`（AC-06〜AC-13、Beat JSON、評価順序）。
- ゲート: spec 審査を4ペルソナ（依頼者・アーキテクト・QA・セキュリティ）で並列実行中。
- spec 審査 Round 1: 依頼者=条件付き承認、アーキテクト/QA/セキュリティ=差し戻し。[重大]を統合し、終端規則・1tick1件・StoryState の snapshot/state_dict 反映・Beat 用 DSL 評価 API とコンテキスト写像・Beat JSON の上限/型/参照整合・AC の具体化を spec へ反映。Round 2 を同4ペルソナで再審査する。
- spec 審査 Round 2: 4ペルソナとも条件付き承認（[重大]0）。[警告]を統合し、`last_fired` の状態/保存、cooldown 式（`tick - last_fired >= cooldown`）、`a` 参照の人数要件、フラグ参照の typo 検出、`CandidateError` の包み、`fire` の再検証契約、秘密・eval/exec 不変条件、AC-11 のフィールド境界と AC-18 を反映。Round 3 を実施する。
- spec 審査 Round 3: 4ペルソナ全員が承認。`docs/spec/story-layer.md` を approved に更新。design フェーズへ。
- design 起草（`docs/design/story-layer.md`）→ 設計審査 Round 1: 4ペルソナとも条件付き承認（[重大]1: pool.conditions の配置矛盾）。指摘を統合し、`evaluate_condition_set` への切り出し（既存 API 維持）、StoryState の不変条件と restore 検証、Beat/State の不変性、world 側 ID/軸検証、used の定義、キャッシュ無効化、デモ設計、AC→テスト名対応を反映。Round 2 を実施する。
- 設計審査 Round 2: 依頼者・アーキテクト・セキュリティ=承認、QA=条件付き承認（[警告]1: AC-13 の exit code 表明）。「審査指摘の反映（Round 2）」節を design に追記し、QA に再確認を依頼。
- 設計審査 再確認: QA=承認。4ペルソナ全員承認で `docs/design/story-layer.md` を approved に更新。tasks フェーズへ。
- tasks 分解（001 条件API / 002 storyコア / 003 world統合 / 005 デモ・文書 / 004 独立テスト）→ tasks 審査 Round 1: 4ペルソナとも条件付き承認（[重大]1: 004→005 依存欠落）。チケットを修正（依存整理、各実装チケットに smoke、001 の touches 拡張、003 の allowed 明示、004 の表明拡充、005 の文書マップ）。Round 2 を実施する。
- tasks 審査 Round 2: 依頼者・QA・セキュリティ=承認、アーキテクト=条件付き承認（[重大]2: smoke の allowed 漏れ・不変条件の両方向）。003 の allowed に smoke を追加、design に両方向不変条件と追記節（smoke 配置・--pack/--seed・gated_romance）、001 の注意書き拡張、005 の決定性 AC を反映。アーキテクトに再確認を依頼。
- tasks ゲート通過（アーキテクト最終承認）。実装: 001（条件API）→ 002（storyコア＋smoke）∥ 独立テスト（コアAC）→ 003（world統合＋層宣言）→ 005（デモ・文書）∥ 統合ACテスト拡張 → restore_dict 公開化。
- 最終検証: `verify.ps1` → inspectionStatus=passed（**278 passed**、ruff/format/mypy OK）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`story_demo.py` → kind 列 [fixed, -, -, special, -, -, fixed, ending]、`DEMO OK: fixed=2 special=1 ending=1 ticks=8`。
- 最終ペルソナレビュー（実装ゲート）を依頼。
- 最終ペルソナレビュー: 依頼者・アーキテクト・QA・セキュリティの4名とも承認。共通 [警告]（フラグ上限・AC-13 の独立テスト）と [警告]（apply_effect・to_dict 往復）を修正し、再確認で承認。
- 最終検証: `verify.ps1` → inspectionStatus=passed（**285 passed**）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`tests/test_story.py` 77 passed。`story_demo.py` → `DEMO OK: fixed=2 special=1 ending=1 ticks=8`。
- 閉loop: Retro（`scenario-engine-retro.md`）と cost JSON を記録し、loop-spec を done に更新。M2 完了。
- 次マイルストーン: ゲーム側 export / フィールド会話（U-005〜U-009 の確定、spec の approved 化が前提）。

## Cycle 11（2026-12-19）: m2-hardening（L4）

- ユーザー指示「L4ループで開発。承認はサブエージェントレビューで」により、M2 最終レビュー残 [提案] とフレーク修正をループ化（`docs/loop/m2-hardening.md`、`allow_*` 全 false）。
- 実装/テスト分離で7項目を消化: docstring 現状化 / Beat.conditions の MappingProxyType＋next_beat コピー / デモの last_fired 観測 / --dump-pack の help・README / 403・415 前のボディ読み切り（Transfer-Encoding・重複CL時は close）/ AST 検査拡張 / 外部 pack の最終行一致。
- ペルソナレビュー Round 1: 4名条件付き承認（条件: MappingProxyType 未実装、_discard_body の検知テスト無し等）→ 修正 → Round 2: 4名承認。
- 最終検証: verify 300 passed（inspectionStatus=passed）、architecture Tier1 0 / exit 0、story_demo 固定行 OK、test_story+test_server_guards 96 passed。
- Retro: `docs/loop/m2-hardening-retro.md`。cost: `docs/loop/cost/runs/m2-hardening__20261219-195431.json`。

## Cycle 12（2026-12-19）: pool-integration（L4）

- ユーザー指示「複数のサブエージェントで検討して別のサブエージェントたちでレビューしてもらって承認をもらい進めてください」。
- 選定: 提案者2名（プロダクト視点・技術視点）が独立に A案（候補プールの WorldSimulator 統合）を推薦 → 依頼者・アーキテクトが承認（条件付き）。
- spec（`docs/spec/pool-integration.md`）: 4ペルソナで R1（差し戻し2・条件付き2）→ R2 全員承認。
- design（`docs/design/pool-integration.md`）: R1（条件付き4）→ R2（QA・セキュリティ・アーキテクト承認、依頼者は文書整合の条件付き）→ 残差修正後に再確認。
- 設計の要点: ペア一致つき filter、pool/pending の状態 API と一括復元、pending の重複排除・上限1000・dropped、world のゲート付き effects 適用、Beat 優先、golden による非破壊表明。
- 実装: 101（pool 状態 API）→ 102（PendingQueue 上限・dropped）→ 103（world 配線・golden・層宣言）→ 104（独立テスト73件）→ 105（文書）。
- 最終検証: verify.ps1 → inspectionStatus=passed（**445 passed**）。review-architecture.ps1 -FailOn warning → Tier1 0 / exit 0。story_demo / pool_demo → DEMO OK。テスト 73 passed。
- 実装ゲート: 4ペルソナ全員承認。Retro: `docs/loop/pool-integration-retro.md`。cost: `docs/loop/cost/runs/pool-integration__20261219-212506.json`。

## Cycle 13（2026-12-19）: generation-pipeline（L4）

- U-001 をユーザー承認（2026-12-19「それでよいです」）で決定: `opencode` CLI 既定モデル・無料枠前提。
- spec（`docs/spec/generation-pipeline.md`）を起草し、4ペルソナで R1〜R4 を反復（[重大]: 層依存 → 列挙爆発 → TemplateGenerator 矛盾）。R4 で全員承認。
- 確定した境界: 生成 LLM はツール無効・run 専用 cwd・引数配列・データ区切り。数値は PackEffectTable からのみ。承認は ApprovalStore に分離し自動入庫なし。
- 次: design フェーズ。

## 残課題（次周回候補）

- 役割条件付き台詞の本文の書き分け（条件の仕組みは実装済み。監督/ライバル専用台詞の拡充は未）
- 伏線フラグのペア単位化（現状は世界全体・無消費と決定済み）
- 神の視点API（/api/state）の分離（ローカル検証専用のまま。是非は本命ゲーム接続時に判断）
- 画像アバター（現状は気分顔文字）。タイプライター演出は逐次表示アニメーションで代替済み

## Cycle 14（2026-12-20）: generation-pipeline 実装・実装ゲート（L4）

- 再開プロトコルで `generation-pipeline` のみ `approved`（未 done）だったため自動選択して再開。Task 202〜205 を実装担当・独立テスト担当・ドキュメント担当のサブエージェント分離で完了（独立テストは実装・smoke を読まず契約から 258 件→回帰追加後 269 件）。
- 実装ゲート R1: 4ペルソナ条件付き承認（[重大]0）。意味チェックプロンプトの 24 KiB 上限・切り詰め、design 依存図/CLI 節、timeout 例外種別、契約メモの docs 同期、`unknown_*` 防御分岐、chunk 内容ドリフト、`CandidateError` 生値エコーの [警告] を修正・文書同期・回帰テスト追加。
- 実装ゲート R2: 4ペルソナ全員承認（[重大]0 / [警告]0）。最終 verify 841 passed / architecture Tier1 0 exit 0 / generation テスト 283 passed（269 + 14）/ 両デモ OK。Retro `docs/loop/generation-pipeline-retro.md`、cost `docs/loop/cost/runs/generation-pipeline__20261220-134028.json`、iterations `docs/loop/generation-pipeline-iterations.md`（末行 `LOOP_DONE`）。loop-spec の完了条件を `[x]` に更新し、2026-12-20 のユーザー閉loop承認後に `status: done` へ更新した。

## Cycle 15（2026-12-20）: generation-hardening（L4）

- ユーザー指示「候補をそのまま進めて」により、`generation-pipeline` Retro の残余 [提案] の小改善を新ループ `generation-hardening` として実施（`docs/loop/generation-hardening.md`、共用ボード、`allow_*` 全 false）。
- 実装（実装担当サブエージェント）: `run_cli` の `env=None` 既定を許可リスト（`build_child_env(os.environ)`）へ、stdout を 1 MiB（`STDOUT_BYTES_MAX`）で有界捕捉し超過時はプロセス終了＋`GeneratorError`（`Popen`＋stdout/stderr 別スレッド、タイムアウトは `GeneratorTimeoutError`、改行正規化維持）、`write_work_config` と `approval._atomic_write_bytes` を `mkstemp` 一意一時ファイル＋`os.replace` に変更（固定名 `.tmp` とリンク追従の余地を除去）。
- 独立テスト（実装非参照）: `tests/test_generation.py` に 14 本/18 ケース追加（269→287）。既定/明示 env、stdout 1 MiB ちょうど/+1/無限出力/早期終了、`write_work_config`・承認保存のハードリンク先不変、timeout 透過・例外型のみ判定、24 KiB ちょうど境界、`max_items` 直接拒否、CLI `cli_flags` 厳密6キー、`CastMember` 空 `forbidden` 拒否等。
- 文書同期: spec / design に env 既定・stdout 上限・一意一時ファイル＋`os.replace`・`write_work_config` を反映。README 859 passed。
- 実装ゲート R1: 4ペルソナ全員承認（[重大]0 / [警告]0、分離:可・サブエージェント審査）。最終検証: verify 859 passed / architecture Tier1 0 exit 0 / generation テスト 301 passed / 両デモ OK。Retro `docs/loop/generation-hardening-retro.md`、cost `docs/loop/cost/runs/generation-hardening__20261220-140743.json`。loop-spec は 2026-12-20 のユーザー閉loop承認後に `status: done` へ更新した。

## Cycle 16（2026-12-20）: part1-sample-game-rework（L4）

- ユーザー指示「複数のサブエージェントから企画段階から詰めなおして今のシナリオ制作基盤はそのままにやり直して私がプレイして満足できるレベルまでブラッシュアップしてください」により、サンプルゲームを全面再設計（`sample-game-scenes` は未着手のまま統合）。
- 3つの企画サブエージェント（ゲームデザイン・プレイヤー体験・物語/コンテンツ）の提案を統合し、「5日間の大会キャンプ」の spec（AC-G20〜G33）/ design を確定。設計ゲートは R1〜R4 で4ペルソナ承認。
- 実装を4担当（エンジン v2・UI 舞台/演出・コンテンツ・export 5資産化）に分離。独立テストは実装非参照で v2 契約へ書き直し（Node engine 68・dom_wiring 13・Python export 47）。
- 実ブラウザで通し確認し、表示不具合3点（第0章・試合結果欄残留・コレクション未記録）を修正・再確認。コンソールエラー0。
- 並行セッションの完了済み作業（台詞改訂・3D音声OFF・field talk）はユーザー判断により独立コミット `cab6877` で採用・整理。
- 実装ゲート: 4ペルソナ承認（[重大]/[警告]0）。最終 verify 910 passed / architecture Tier1 0 exit 0。Retro `docs/loop/part1-sample-game-rework-retro.md`、cost `docs/loop/cost/runs/part1-sample-game-rework__20261220-185529.json`。ローカルコミット `70cb02f`（実装）・`e798da4`（テスト）・`caf70cb`（文書）。ユーザー承認で閉loop（status: done）。
