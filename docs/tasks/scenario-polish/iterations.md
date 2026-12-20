# Scenario Polish: 実施ログ

- 目的: 試作シナリオ（1部 日本一編）を仕上げる改善ループ。
- バックログ: [proposals.md](proposals.md)
- ロードマップ: [roadmap.md](roadmap.md)（M1〜M15）
- 方式: サブエージェントでレビュー → 優先度順に改善 → verify → 再レビュー。

## 実施サイクル（2026-12-19）

| # | 内容 | 結果 |
|---|---|---|
| 1 | エンジン欠陥の修正: 役割条件のスロット対応、テンプレート検証（effects None/bool・未知話者・重複ID・帯域外・空text）、Markdown の話者名二重表示 | 回帰テスト3件。golden 再生成。verify OK |
| 2 | 1部メインストーリーの beat pack（`data/part1_story.json`、16 beats、勝利/敗北エンディング到達を検証）と改善バックログの作成 | 両エンディング到達を確認 |
| 3 | 口調差し込み層: `{a_first}` / `{b_first}` / `{a_honorific}` / `{b_honorific}`、5人の一人称・呼称、台詞11行の差し替え | 回帰テスト3件。verify OK |
| 4 | 帯域の再設計と場所タグ: 30〜49 の空隙解消、max=100 の飽和緩和、`places` による絞り込み、distant_smalltalk の修正 | 0〜100 全値で候補 ≥1・最大15。verify OK |
| 5 | 対立・恋愛アークの拡充: 対立3場面、恋愛4場面、romance 軸の有効化、監督の恋愛効果の整理 | 29場面。帯域カバレッジ維持。verify OK（461 passed） |
| 6 | 採用計画 #6（M1＋M2）: 単独行動ログの集約（tick ごと1行、同場所に他者・練習・フラグ付きは個別）、本文/POV ラベル、POV はプレイヤー先頭、伝聞「〜と聞いた」、`--include-solo` | 回帰テスト3件。golden 不変。verify OK（464 passed）。U-018 は協議中 |
| 7 | M3 フラグDAG第1段: `requires_all` 正規化・型検証・宣言→参照の閉包/到達性検査（fail-closed）、旧 requires_flag 互換 | verify OK（481 passed）。golden 不変 |
| 8 | M4 モノローグ最小版: story 行の `inner`（省略時は完全後方互換）、決勝前・勝利に各1行、Markdown で（心の声） | verify OK（485 passed）。golden 不変 |
| 9 | M5 フラグDAG第2段: `requires_any` / `forbids`、story external の読み取り共有、厳密到達性BFS＋上限 | 協議 D-M5 で決定。verify OK（514 passed）。golden 不変 |
| 10 | M6 片思い第1段: `relationships`（向き付き複数条件を AND、pool DSL 再利用） | verify OK（518 passed）。golden 不変 |
| 11 | M7a 片思い第2段: 非対称ミラー2場面（帯域72〜79・romance非対称）、帯域上限は維持 | 協議 D-M7（保守側を既定）。verify OK（520 passed）。golden 不変 |
| 12 | M8 romance 相互許可の選択ゲート: 明示マーカー `requires_romance_allowed`（既定false）を芽生え・誘い・告白に付与。効果側ゲートは維持 | 協議 D-M8（保守側を既定）。verify OK（523 passed）。golden 不変 |
| 13 | M9 L-3: narrator 規範（最大1行・単独禁止）と生データ検査。L-1 は一様選択＋テンプレート直近回避を文書化 | 協議 D-M9（L-1 は保守側を既定）。verify OK（524 passed）。golden 不変 |
| 14 | M10 時間帯タグ: エンジンの `time` 対応（list[str] 完全一致・無タグ=全時間帯）＋本文根拠のある1件のタグ＋場所タグ台帳 | 協議 D-M10。verify OK（529 passed）。golden 不変 |
| 15 | M11a 話者別台詞上書き: 行単位 `by_character`（乱数非消費）＋`build_context` に forbidden＋既知プレースホルダ検査 | 協議 D-M11（保守側を既定）。verify OK（534 passed）。golden 不変。データ適用は保留 |
| 16 | M12 帯域表の文書化: 5帯域の定義（疎遠〜絆）と連続性・全場面所属の機械検査。max=100 の扱いを明記 | verify OK（536 passed）。golden 不変 |
| 17 | M13 有効軸整合チェック: 無効軸への effects_by_axis は構築時に明示警告（黙って無視しない）。軸キーの型検証も追加 | verify OK（539 passed）。golden 不変 |
| 18 | M14 群像第1段: c スロットの構造拡張（決定的選択・話者写像・3人 participants/witnesses・効果は a/b のみ・pool 対象外） | 協議 D-M14。verify OK（544 passed）。golden 不変 |
| 19 | M15 群像第2段: 群像場面2本（三人での振り返り／監督を交えて）を帯域76〜79で投入 | 協議 D-M15（保守側を既定）。verify OK（546 passed）。golden 不変 |
| 20 | ポストロードマップ再評価: 高帯域の新場面の発火率を実測し、片思い2場面の romance しきい値を 45/30→45/40 に調整 | 実測 0回→8回。帯域・golden 不変。verify OK（546 passed） |
| 21 | 累積レビュー（エンジン／データ／ドキュメントの3独立レビュアー）と修正: c 予約・null variants・by_character の c 走査・未知軸警告・POV の player 判定・データの口調/整合・spec 更新 | [重大] 2件を修正、[重大] 0 に。verify OK（551 passed）。golden 不変 |
| 22 | story pack の条件整合: 日常期間ウィンドウ、屋上ボーナスの同席条件、勝利 Beat の参加者。実 BeatPack を駆動する両エンディング到達テストを追加 | verify OK（553 passed）。golden 不変 |
| 23 | ゲーム接続の総仕上げ: 3Dゲームに音声OFFモード、サンプルゲームの旧契約テストをv2へ書き直し（68/68）、export/dist 再生成、両ゲームを実ブラウザでテストプレイ | verify OK（910 passed）。golden 不変 |

## 現状

- 台詞データ 33場面、帯域 0〜100 をカバー、場所タグ・口調差し込み・対立/恋愛/片思い/群像の場面群。
- 1部の beat pack（`data/part1_story.json`）で共通シーン→日常→エンディングの流れが動く。
- 最新サンプルラン: `data/runs/run_20261219T141129280ms_seed42.{json,md}`。

## 残り（2026-12-20 再評価・採用済み計画）

次反復の採用計画: #6 完了（2026-12-20）、#7 完了（2026-12-20）。次は #8=モノローグ最小版（M4）。以降は下記の順。

1. [完了 2026-12-20] 単独行動ログの削減＋POV 輸出仕上げ（H-4＋M-4）: 最新ランは48話中36話（75%）が単独・台詞なし。`export_markdown` の表示のみ変更し golden は不変にする。POV 節のラベル・順序と U-018 を同時に決める（U-018 は D-U018 で A に決定）。
2. [完了 2026-12-20] フラグDAG整備 第1段（H-3）: dialogue 層は requires_flag 4件・sets_flag 4件。`requires_all` の正規化＋型検証＋「宣言→設定→参照」閉包・到達性のデータ検査を fail-closed で追加する（`requires_any` / `forbids` / external 注入は第2段）。
3. [完了 2026-12-20] モノローグ最小版（M-3 の一部）: story 行に `inner` を追加し、決勝前・勝利に各1行。群像（c スロット）は保留。
4. [完了 2026-12-20] 片思いの文章化（M-2 残り）: relationship の複数条件（M6）・非対称場面（M7a）・romance 相互許可の選択ゲート（M8、明示マーカー）を実装。片思い場面の自然発火率は M8 後の実測で再評価する。
5. [一部完了 2026-12-20] lines_variants の選択規則＋narrator 比率（L-1＋L-3）: L-3 は規範＋検査を実施。L-1 は一様選択を文書化し、variant 単位の回避は M11 後に再評価。
6. [完了 2026-12-20] 時間帯タグ（M-1 残り）: `time` のエンジン対応（完全一致・無タグ=全時間帯）と根拠ベースの1件タグ。場所タグ残り4場面は意図的に無タグ（台帳で固定）。
7. [一部完了 2026-12-20] 口調の残り（H-2）: forbidden の文脈追加と行単位 `by_character`（乱数非消費）は完了。データ適用と話者別 variants の拡充は保留。
8. [完了 2026-12-20] 帯域表の文書化（H-1 残り）: 5帯域（疎遠〜絆）を定義し、連続性と全場面の所属を機械検査。`max_primary=100` の扱いも明記。
9. [完了 2026-12-20] 有効軸整合チェック（L-2）: 無効軸への effects_by_axis は構築時に明示警告（黙って無視しない）。1部データは有効軸のみ。
10. [完了 2026-12-20] 群像シーン（M-3 残り）: c スロットのエンジン構造（決定的選択・3人記憶・効果は a/b のみ）と群像場面2本（帯域76〜79）。
