# Scenario Polish: ループ実行ログ

- 形式: 1回転1エントリ。追記のみ。停止した回も消さない。
- ロードマップ: [roadmap.md](roadmap.md)（M1〜M15）
- 決定ログ: [decisions.md](decisions.md)

## #0 2026-12-20 ロードマップ採用（M1〜M15）

- 種別宣言: 文書（golden への影響: 不変）
- 内容: 3サブエージェント草案（マイルストーン分割 / 並列化設計 / 検証ゲート設計）を統合し `roadmap.md` を採用。`proposals.md` の再評価列と `iterations.md` の残りリストを同期。
- verify: exit=0 inspectionStatus=passed（464 passed。#6 のコード変更を含む）
- レビュー: 統合役が3草案の相違点（H-3 の段階分割、片思いの位置、golden 手続き）を突き合わせ済み。
- 次アクション: M2 の U-018 協議 → 決定を `decisions.md` へ記録 → M2 done → M3。

## #6 2026-12-20 M1＋M2 表示系（H-4＋M-4 のコード部分）

- 種別宣言: 表示（golden への影響: 不変）
- 変更ファイル: `src/scenario_engine/world/sim.py` / `scripts/demo_run.py` / `tests/test_world_sim.py`
- verify: exit=0 inspectionStatus=passed / pytest 464 passed
- テスト名集合: 追加 3 / 削除 0 / skip 化 0
  - `test_Markdownの単独行動は既定で集約されinclude_soloで個別表示`
  - `test_Markdownの単独行動でも意味のある行動は残す`
  - `test_MarkdownのPOVはプレイヤー先頭で伝聞に表現が付く`
- 赤→緑: 変異「`place_counts == 1` → `== 2`」で上記2テストが赤（2 failed）→ 戻して 5 passed。
- golden: 不変（golden テスト green。golden は markdown/POV を対象外のため、専用テストで補完）。
- レビュー: [重大] 0 / [警告] 1（export_markdown の完全一致スナップショットは未整備。部分文字列の表明に留まる）/ [提案] 0
- 停止: なし。ただし U-018 未決のため M2 は完了扱いにしない。
- 偽の緑チェック: 変異チェック済み／原因含有入力あり（他者同席・練習・フラグ）／境界は未整備（例外）。完全一致スナップショットは M2 完了時に強化する。
- 次アクション: U-018 の協議結果を記録し、M2 を done にする。

## #7 2026-12-20 M3 フラグDAG第1段（H-3）

- 種別宣言: 構造＋データ検査（golden への影響: 不変）
- 変更ファイル: `src/scenario_engine/world/sim.py`（`normalized_requires` / `_valid_templates` / `_pick_template`）、`tests/test_part1_data.py`（新規）、`docs/design/agent-runtime.md`
- verify: exit=0 inspectionStatus=passed / pytest 481 passed
- テスト名集合: 追加 16 / 削除 0 / skip 化 0
- 陽性対照: 未宣言フラグ参照・循環して到達不能、の壊れたデータで検査が ValueError になることをテストで固定（検査を外せば `pytest.raises` が赤になる）。
- golden: 不変
- レビュー: [重大] 0 / [警告] 1（`_valid_templates` は不正な requires を従来どおり黙って落とす。ローダのパス・件数一致テストで無言ドロップを検知する）/ [提案] 0
- 停止: なし
- 偽の緑チェック: 原因含有入力あり（未宣言・循環）／境界（0・上限・上限+1）／後方互換（旧 requires_flag）／データは生 JSON を直接検査。
- 次アクション: M4 モノローグ最小版。

## #8 2026-12-20 M4 モノローグ最小版（M-3 の一部）

- 種別宣言: 構造（行種別の追加。golden への影響: 不変）
- 変更ファイル: `src/scenario_engine/story/beats.py`（`LINE_KEYS` / `_parse_lines` / `StoryLine.inner` / `to_dict`）、`src/scenario_engine/world/sim.py`（Episode 写像・Markdown 表示）、`data/part1_story.json`（決勝前・勝利に各1行）、`tests/test_story.py`、`tests/test_part1_data.py`
- verify: exit=0 inspectionStatus=passed / pytest 485 passed
- テスト名集合: 追加 4 / 削除 0 / skip 化 0
  - `lineのinner_trueは可_1は拒否`（パラメータ）
  - `test_innerは省略時に後方互換でtrueのみ保持される`
  - `test_inner行はEpisodeとMarkdownへ心の声として伝わる`
  - `test_1部ストーリーのbeat_packが読めinner行を2つ持つ`
- 後方互換: `inner` 省略時は `to_dict` / Episode.dialogue のキーが増えない（true のときだけ `inner` を出す）。
- golden: 不変（golden は story なし）
- レビュー: [重大] 0 / [警告] 0 / [提案] 0
- 停止: なし
- 偽の緑チェック: 型不正（1）の拒否／省略時の完全一致（キー増なし）／実経路（step→Episode→export）で表明／データは BeatPack として実際に読む。
- 次アクション: M5 フラグDAG第2段（協議でスコープ確定）。

## #9 2026-12-20 M5 フラグDAG第2段（H-3）

- 種別宣言: エンジン（フラグ評価の拡張。golden への影響: 不変）
- 決定: `decisions.md` の D-M5（external は story 台帳を読み取り専用共有、forbids は非単調フィルタ、到達性は exact BFS＋上限、データ変更は別回転）。
- 変更ファイル: `src/scenario_engine/world/sim.py`（`normalized_flag_guard` / `_pair_flags` / `_valid_templates` / `_pick_template` / `_pair_context`）、`tests/test_part1_data.py`、`docs/design/agent-runtime.md`
- verify: exit=0 inspectionStatus=passed / pytest 514 passed
- テスト名集合: 追加 29 / 削除 0 / skip 化 0（決定表・実行時ゲート全列・BFS 陽性/陰性対照・上限超過・external 共有）
- 陽性対照: forbids で唯一の経路が塞がれる合成データは到達不能で赤、代替経路を足すと緑。may 解析へ退化した実装では陽性対照が赤にならない。
- golden: 不変（データ未変更。golden はフラグ台帳を含まないため、フラグ意味論の証拠には専用テストを使う）。
- レビュー: [重大] 0 / [警告] 0 / [提案] 0
- 停止: なし
- 偽の緑チェック: 上限超過を黙って合格させない／文字列 `forbids` の1文字分解を拒否／`requires ∩ forbids` の充足不能を拒否／陽性・陰性対照あり。
- 次アクション: M6 片思い 第1段（向き付き複数 relationship 条件）。

## #10 2026-12-20 M6 片思い 第1段（M-2）

- 種別宣言: エンジン（関係条件の拡張。golden への影響: 不変）
- 変更ファイル: `src/scenario_engine/world/sim.py`（pool 条件 DSL の再利用、`_valid_templates` / `_pick_template`）、`tests/test_part1_data.py`、`docs/design/agent-runtime.md`
- verify: exit=0 inspectionStatus=passed / pytest 518 passed
- テスト名集合: 追加 4 / 削除 0 / skip 化 0（向き付き・複数AND・min/max境界・不正条件の除外）
- golden: 不変（データ未変更）
- レビュー: [重大] 0 / [警告] 1（`relationships` の軸名は読み込み時に検証しない。未知軸は feeling の既定値50で評価される）/ [提案] 0
- 停止: なし
- 偽の緑チェック: A→B と B→A を別値で固定／min-1・min・max・max+1 の境界／不正条件は実際にテンプレートから外れることを確認。
- 次アクション: M7 片思い 第2段（非対称場面の投入。データ変更＋golden 手続きのため協議が必要）。

## #11 2026-12-20 M7a 片思い 第2段（M-2）

- 種別宣言: データ（場面2本の追加。golden への影響: 不変）
- 決定: `decisions.md` の D-M7（協議は収束せず保守側を既定。帯域72〜79＋romance非対称、golden 再生成なし）。
- 変更ファイル: `data/part1_dialogue.json`（`onesided_glance` / `onesided_oblivious`）、`tests/test_part1_data.py`、`docs/tasks/scenario-polish/roadmap.md`・`iterations.md`（件数同期）
- verify: exit=0 inspectionStatus=passed / pytest 520 passed
- テスト名集合: 追加 2 / 変更 1（件数 29→31）/ 削除 0 / skip 化 0
  - `test_1部データの関係条件は有効軸と既知トークンを参照する`
  - `test_実データの片思い場面はromanceの向きで排他に選ばれる`
- golden: **不変**（`SCENARIO_UPDATE_GOLDEN` 未設定で golden テスト2ファイルとも green。帯域72〜79・romance条件は現 golden の到達値と交わらない）
- 帯域カバレッジ: 上限15を維持（72〜79 は 12〜13）。
- レビュー: [重大] 0 / [警告] 1（極端帯域で自然発火が稀な可能性。M8 後に実測して再評価）/ [提案] 0
- 停止: なし
- 偽の緑チェック: 実データ2場面を方向別に排他で表明／axis・参照トークンをデータ検査／両高・両低で不成立／golden を場面の証拠にしていない。
- 次アクション: M8 romance 相互許可ゲート。

## #12 2026-12-20 M8 romance 相互許可の選択ゲート（M-2）

- 種別宣言: エンジン＋データ（マーカー付与。golden への影響: 実測不変）
- 決定: `decisions.md` の D-M8（協議は収束せず保守側を既定。明示マーカー方式、3場面のみ）。
- 変更ファイル: `src/scenario_engine/world/sim.py`（`_valid_templates` / `_pick_template`）、`data/part1_dialogue.json`（`romance_awakening` / `date_invite` / `confession` に `requires_romance_allowed: true`）、`tests/test_part1_data.py`
- verify: exit=0 inspectionStatus=passed / pytest 523 passed
- テスト名集合: 追加 3 / 削除 0 / skip 化 0
  - `test_requires_romance_allowedは不許可ペアだけ候補から外す`
  - `test_requires_romance_allowedの既定はfalseで型不正は落とす`
  - `test_恋愛文脈マーカーは3場面だけに付く`
- golden: **不変**（マーカー3場面は seed=7 の8tickで不許可ペアに選ばれなかった。`SCENARIO_UPDATE_GOLDEN` 未設定で golden 2ファイルとも green）
- レビュー: [重大] 0 / [警告] 1（マーカーはデータ追加時に付け忘れうる。3場面の固定テストで変更は可視化されるが、自動述語ではない）/ [提案] 0
- 停止: なし
- 偽の緑チェック: 両方向の不許可を表明／許可ペアの陽性対照／既定 false の後方互換／bool 以外は実際に落ちる／`gated_romance` を許可の証拠に使わない。
- 次アクション: M9 L-1＋L-3（variant 選択規則と narrator 比率。golden に影響しうるため協議から）。

## #13 2026-12-20 M9 L-3 規範＋検査（L-1 は文書化のみ）

- 種別宣言: 文書＋データ検査（golden への影響: 不変。コード・データ未変更）
- 決定: `decisions.md` の D-M9（L-3 は3者一致、L-1 の挙動変更は収束せず保守側を既定＝文書化のみ）。
- 変更ファイル: `tests/test_part1_data.py`、`docs/design/agent-runtime.md`
- verify: exit=0 inspectionStatus=passed / pytest 524 passed
- テスト名集合: 追加 1 / 削除 0 / skip 化 0
  - `test_narratorは1つの選択肢に最大1行で単独にならない`（陽性対照つき）
- golden: 不変（コードもデータも変えないため。M9 の golden 欄「再生成」は予測であり、実測で不要と判断）
- レビュー: [重大] 0 / [警告] 1（variant 単位の直近回避は未実装。48tick×3seed で同一 variant の連続が 0〜2 回実測されており、M11 後に再評価）/ [提案] 0
- 停止: なし
- 偽の緑チェック: narrator 2行・narrator 単独の合成入力が実際に赤くなる／31場面の base と全 variants を検査／比率クォータのような恣意的な定数は置かない。
- 次アクション: M10 時間帯タグ＋場所タグ残り（データ変更。golden に影響しうるため協議から）。

## #14 2026-12-20 M10 時間帯タグ＋場所タグ残り（M-1）

- 種別宣言: エンジン＋データ（golden への影響: 実測不変）
- 決定: `decisions.md` の D-M10（2回転に分割。`time` は list[str] 完全一致・無タグ=全時間帯。データは本文根拠のある1件のみ。残りは意図的に無タグ）。
- 変更ファイル: `src/scenario_engine/world/sim.py`（`_valid_templates` / `_pick_template`）、`data/part1_dialogue.json`（`post_match_promise` に `time: ["夕方"]`、`greeting_warm` の固定「部室」→`{place}`）、`tests/test_world_sim.py`、`tests/test_part1_data.py`
- verify: exit=0 inspectionStatus=passed / pytest 529 passed
- テスト名集合: 追加 5 / 削除 0 / skip 化 0
  - `test_時間タグは現在の時間帯と一致する場合のみ候補になる`
  - `test_場所タグと時間タグはANDで絞り込む`
  - `test_時間タグの型不正はテンプレートごと落ちる`
  - `test_時間タグは設定済みの時間帯だけを重複なく指す`
  - `test_場所タグの意図的な未指定は台帳どおり`
- golden: **不変**（`SCENARIO_UPDATE_GOLDEN` 未設定で golden 2ファイルとも green。M10a のエンジンのみの時点でも不変を確認）
- レビュー: [重大] 0 / [警告] 1（time タグは1件のみ。意味付けの拡充は内容判断として保留）/ [提案] 0
- 停止: なし
- 偽の緑チェック: slot 0/1/2/3 を回して一致帯だけを集合で表明／型不正4種／places×time の4象限／データは slots 部分集合と台帳で固定／カスタム slots は完全一致の契約。
- 次アクション: M11 口調の残り（H-2。`speech`/`forbidden` の voice profile 参照、話者別 variants）。

## #15 2026-12-20 M11a 話者別台詞上書き＋禁止事項の文脈（H-2）

- 種別宣言: エンジン（行単位 override と文脈項目の追加。golden への影響: 不変）
- 決定: `decisions.md` の D-M11（スキーマ形は収束せず保守側を既定。乱数非消費の `by_character`、データ適用 M11b は golden 承認待ち）。
- 変更ファイル: `src/scenario_engine/world/sim.py`（`_lines_ok` / `_interact_template` / `build_context`）、`tests/test_world_sim.py`、`tests/test_part1_data.py`
- verify: exit=0 inspectionStatus=passed / pytest 534 passed
- テスト名集合: 追加 5 / 削除 0 / skip 化 0
  - `test_話者別の台詞上書きは一致した話者だけに効く`
  - `test_話者別上書きの不正形はテンプレートごと落ちる`
  - `test_話者別上書きは乱数を消費しない`
  - `test_自分の文脈にだけ禁止事項が入る`
  - `test_台詞のプレースホルダは既知集合の部分集合`
- golden: **不変**（データ未使用のため。`SCENARIO_UPDATE_GOLDEN` 未設定で green）
- レビュー: [重大] 0 / [警告] 1（データ適用 M11b は未実施。golden に片思い場面を直したいテンプレートが出るため、再生成承認が必要）/ [提案] 0
- 停止: なし
- 偽の緑チェック: 一致/不一致の両方向／上書き本文のプレースホルダ展開／不正形6種が実際に落ちる／RNG 状態の完全一致で非消費を表明／未知プレースホルダは陽性対照つき。
- 次アクション: M12 帯域表の文書化（H-1 残り。docs＋検査）。

## #16 2026-12-20 M12 帯域表の文書化（H-1 残り）

- 種別宣言: 文書＋検査（golden への影響: 不変）
- 変更ファイル: `docs/design/agent-runtime.md`（§6.6 関係値の帯域）、`tests/test_part1_data.py`
- verify: exit=0 inspectionStatus=passed / pytest 536 passed
- テスト名集合: 追加 2 / 削除 0 / skip 化 0
  - `test_帯域表は0から100を隙間なく覆う`
  - `test_全場面がいずれかの帯域に属し各帯域に場面がある`
- 内容: 0〜19 疎遠 / 20〜39 顔見知り / 40〜59 仲間 / 60〜79 信頼 / 80〜100 絆。帯域は排他でなく段階ラベル。`max_primary=100` の2場面は山場に限定し、候補上限（最大15）の別テストで飽和を押さえると明記。
- golden: 不変（コード・データ未変更）
- レビュー: [重大] 0 / [警告] 0 / [提案] 0
- 停止: なし
- 偽の緑チェック: 境界の連続性を固定／全帯域に場面があることを確認（空の帯域を作らない）／帯域所属は範囲交差で判定。
- 次アクション: M13 有効軸整合チェック（L-2）。

## #17 2026-12-20 M13 有効軸整合チェック（L-2）

- 種別宣言: エンジン検査（golden への影響: 不変）
- 変更ファイル: `src/scenario_engine/world/sim.py`（`unknown_axis_effects` / `_valid_templates` / `__init__`）、`tests/test_world_sim.py`、`tests/test_part1_data.py`
- verify: exit=0 inspectionStatus=passed / pytest 539 passed
- テスト名集合: 追加 3 / 削除 0 / skip 化 0
  - `test_無効軸への効果は警告を出して無視される`
  - `test_有効軸への効果は警告しない`
  - `test_effects_by_axisは有効軸だけを指す`
- 方式: 無効軸への effects_by_axis は構築時に `UserWarning`（黙って無視しない）。テンプレートは残す。軸キー自体の型不正は従来どおりテンプレートごと落とす。
- golden: 不変（1部データは有効軸のみ）
- レビュー: [重大] 0 / [警告] 0 / [提案] 0
- 停止: なし
- 偽の緑チェック: 警告の有無を両方向で表明（無効軸で警告・有効軸で警告なし）／無効軸の効果が Episode に記録されないことも表明／データ側で有効軸のみを検査。
- 次アクション: M14 群像 第1段（c スロットの構造拡張。大規模のため協議から）。

## #18 2026-12-20 M14 群像第1段（M-3）

- 種別宣言: エンジン（c スロットの構造拡張。golden への影響: 不変）
- 決定: `decisions.md` の D-M14（c は同席する3人目・決定的選択・効果は a/b のみ・pool 対象外・d は保留）。
- 変更ファイル: `src/scenario_engine/world/sim.py`（`_lines_ok` / `_valid_templates` / `_c_capable` / `_select_c` / `_pick_template` / `_interact_template` / `_step_inner`）、`tests/test_world_sim.py`
- verify: exit=0 inspectionStatus=passed / pytest 544 passed
- テスト名集合: 追加 5 / 変更 2 / 削除 0 / skip 化 0
  - 追加: `test_c行の話者は3人目に写像されプレースホルダも展開される` / `test_c条件は同席者と役割で決定的に選ばれ乱数を消費しない` / `test_c不在のときcテンプレートは候補外になる` / `test_c場面の効果は主ペアだけに適用される` / `test_c参加時も非参加者の記憶は増えない`
  - 変更: 未知話者の不正例を c→d へ（検出力維持）/ 不正テンプレート一覧に c_role 型不正を追加
- golden: **不変**（データに c テンプレートが無いため。`SCENARIO_UPDATE_GOLDEN` 未設定で green）
- レビュー: [重大] 0 / [警告] 1（relationships に c トークンを入れていない。現データは a/b のみで実害なし。入れる場合は pool DSL とデータ検証の同時拡張が必要）/ [提案] 0
- 停止: なし
- 偽の緑チェック: c 不在の否定表明には a/b テンプレートが選ばれる正の対照を併置／話者写像・participants・witnesses・記憶・効果先を完全一致で表明／c 選択の前後で RNG 状態一致／既存 golden と pool テスト緑。
- 次アクション: M15 群像第2段（群像場面のデータ投入。golden に影響しうるため協議から）。

## #19 2026-12-20 M15 群像第2段（M-3）

- 種別宣言: データ（群像場面2本の追加。golden への影響: 実測不変）
- 決定: `decisions.md` の D-M15（協議は配置で分かれたが、帯域上限と golden を緩めない点は一致。収束しない配置は保守側を既定＝帯域76〜79）。
- 変更ファイル: `data/part1_dialogue.json`（`ensemble_debrief` / `ensemble_coach_note`）、`tests/test_part1_data.py`、`docs/tasks/scenario-polish/roadmap.md`・`iterations.md`（件数同期）、`src/scenario_engine/world/sim.py`（docstring の speaker 表記を c 対応に修正）
- verify: exit=0 inspectionStatus=passed / pytest 546 passed
- テスト名集合: 追加 2（パラメータで2場面）/ 変更 1（件数 31→33）/ 削除 0 / skip 化 0
  - `test_実データの群像場面はcが同席するときだけ選ばれる`
- golden: **不変**（帯域76〜79は golden の双方向最小 affinity 最大59 と交わらない。`SCENARIO_UPDATE_GOLDEN` 未設定で green）
- 帯域カバレッジ: 上限15を維持（76〜79 は 12→14）。
- レビュー: [重大] 0 / [警告] 1（高帯域配置のため自然発火は稀。M12 の帯域表と実発火率の再評価で見直す）/ [提案] 0
- 停止: なし
- 偽の緑チェック: c 同席での正の対照／c 不在で None／participants の順序込み完全一致／非参加者の feelings 不変／既存の帯域・golden 緑。
- 次アクション: ロードマップ M1〜M15 の P0〜P3 を一巡。未実施の保留項目（M11b データ適用、L-1 variant 回避、time タグ拡充）は再検討条件つきで記録済み。

## #20 2026-12-20 ポストロードマップ再評価: 片思い場面のしきい値

- 種別宣言: データ（golden への影響: 不変）
- 背景: 高帯域の新場面の自然発火率を再評価（150 tick × 3 seed）。現行の romance 45/30 は帯域72〜79と同時成立が0回だった。
- 変更ファイル: `data/part1_dialogue.json`（片思い2場面の低い側の上限 30→40）
- 決定: `decisions.md` の D-POST1。
- 実測: 45/30 = 0回 → 45/40 = 8回（450 ペア×tick）。帯域72〜79は維持。
- golden: 不変（帯域が golden 到達域外）
- レビュー: [重大] 0 / [警告] 0 / [提案] 0
- 次アクション: 保留項目（M11b、L-1、time タグ拡充）は再検討条件つきで保留。新たな要求があればそこから再開。

## #21 2026-12-20 累積レビュー（エンジン／データ／ドキュメント）

- 種別宣言: レビュー＋修正（golden への影響: 不変）
- レビュー: 3独立レビュアー。エンジン [重大]0・[警告]5／データ [重大]2・[警告]9／ドキュメント [重大]0・[警告]7。
- 修正した [重大]:
  - `manager_care`: `{a_honorific}` 単独使用で「さんは体調を…」になる不整合を `{b}は…してね` に修正。
  - `ensemble_coach_note`: c（監督）が b を `{b_first}`（b の一人称）で呼ぶ論理誤りを `{b}は…` に修正。
- 修正した [警告]（エンジン）:
  - `lines_variants: null` が検証を通り実行時 TypeError → 読み込み時にキー除去。
  - c の同 tick 二重予約 → `reserved`（done）を選択経路へ伝播。
  - `by_character` の上書き本文に含まれる `{c...}` が c 選択に反映されない → 走査対象に追加（`{c` 前方一致も正規表現へ）。
  - `relationships` の未知軸・未知参照が無言で不成立 → 構築時に警告。
  - `sets_flag` の型未検証・フラグ名の前後空白 → 検証＋strip に統一。
  - POV 先頭を `"player"` リテラルから `is_player` 判定へ。
  - Markdown 全文のハッシュによる完全一致スナップショットを追加（M2 の既知ギャップを解消）。
- 修正した [警告]（データ・ドキュメント）:
  - `greeting_warm` の `{a_honorific}のいない` → `{b}のいない`、`ensemble_coach_note` の `{c}{c_honorific}` → `{c}`。
  - `p1_04` の「決勝」→「準決勝」（`p1_06` の準決勝対決と整合）、`p1_14_ending_lose` の `when` に「敗北」を追加。
  - story グローバルフラグ合流（D-M5）が spec・用語集と矛盾していた点を更新（`pool-integration.md`、`story-layer.md`、`glossary.md`）。
  - `roadmap.md` の現状値、`proposals.md` の状態列の位置づけ、`iterations.md` の見出し日付、`agent-runtime.md` の 4 tick 表記を修正。
- 保留（M11b／今後の磨き上げへ）: 汎用行の男性的固定語（俺・お前・うるせぇ 等）、`director_advice`・`compliment` の監督口調、`romance_awakening` の呼称向き、`rejected` の帯域と romance 条件、`share_secret_witnessed` の場所主張、`greeting_first` の帯域、story Beat の場所・時間条件と `p1_15` の再発火条件。
- verify: exit=0 inspectionStatus=passed / pytest 551 passed
- テスト名集合: 追加 5（null variants / c 予約 / by_character の c / relationships 警告 / Markdown ハッシュ）/ 削除 0 / skip 化 0
- golden: 不変
- レビュー後: [重大] 0（残りは上記の保留項目のみ）
- 次アクション: 保留項目は再検討条件つき。新しい要求があればそこから再開。

## #22 2026-12-20 story pack の条件整合

- 種別宣言: データ（story）＋テスト（golden への影響: 不変。golden は story を使わない）
- 変更ファイル: `data/part1_story.json`、`tests/test_part1_data.py`
- 内容:
  - `p1_15_daily_practice` の再発火: 「予選前夜」を直接条件にするのをやめ、`p1_01` が立て `p1_08` が消す「日常期間」ウィンドウに変更（決勝戦後にも休憩が入る問題を防ぐ）。
  - `p1_16_rooftop_bonus` に `all_participants_here: true` を追加（プレイヤーだけ屋上に居てミナト不在でも成立していた）。
  - `p1_10_victory` の participants に sena / kurogane_jr を追加（「みんなのおかげだ」と台詞の人数を合わせる。効果は従来どおり player/akagi/minato のみ）。
- テスト名集合: 追加 2 / 削除 0 / skip 化 0
  - `test_1部ストーリーは勝利と敗北の両エンディングに到達できる`（実 BeatPack を tick 順に駆動。外部フラグで分岐、日常期間が決勝前に閉じることを表明）
  - `test_1部ストーリーの屋上ボーナスは関係値で決まる`（trust 50 で発火・10 で不出）
- verify: exit=0 inspectionStatus=passed / pytest 553 passed
- golden: 不変
- レビュー: [重大] 0 / [警告] 0 / [提案] 0
- 停止: なし
- 偽の緑の点検: エンディングは ID で完全一致（最後の Beat）、屋上ボーナスは条件を1つ変えた陰性対照つき、p1_15 は前後関係（p1_08 より前）で表明。
- 次アクション: 残りの内容改善（口調の汎用行など）は作家判断のため保留。

## #23 2026-12-20 ゲーム接続の総仕上げ・サンプルゲームの修復・音声OFF

- 種別宣言: 横断（ゲーム接続／サンプルゲーム／音声。scenario データの golden への影響: 不変）
- 3Dゲーム（鉄屑の逃走経路）:
  - `AudioMode` に `off` を追加（`audio.ts` / `main.ts` / `types.ts` / `platform.ts` / `index.html`）。マスター Gain と CRT ハムを一元制御し、BGM・効果音・ボイス・実況を無音化。既存の音響ボタンは standard→enhanced→off の3段階、`M` キー、セーブ永続化、`debugSetAudioMode('off')` に対応。
  - esbuild で `dist/bundle.js` を再構築。
- サンプルゲーム（sample_game/part1_japan1）:
  - `engine.js` は承認済み v2 設計どおりで変更なし（自己検証 19/19）。旧 v1 契約の `engine.test.cjs` を v2 契約へ書き直し、**68/68 pass**（検知力を落とさず、偽の緑も修正）。
  - export/build 層を修正し、`game_data.js` と `dist/part1_japan1.html` を再生成。export 系テスト 47 passed。
- 実ブラウザでのテストプレイ:
  - サンプルゲーム: タイトル→開始→行動→章イベント会話→ミニマップから交流→屋上で励まし→関係値 +3/+2（好感度）・+2/+1（信頼）の適用を確認。コンソールエラーなし。音声トグル（🔊/🔇）あり。
  - 3Dゲーム: `debugSetAudioMode('off')` で「音響: OFF」表示、`enhanced` で復帰を確認。コンソールエラーなし。
- verify: exit=0 inspectionStatus=passed / pytest **910 passed**（Node engine 68、export/build 47、DOM 結線を含む）
- golden: 不変
- レビュー: [重大] 0 / [警告] 1（3Dゲームの無音は実聴では未確認。UI とコード経路のみ確認）/ [提案] 0
- 停止: なし（途中、外部プロセスによるファイル変更で一時的にテストが赤になったが、正本から再生成して解消）
- 偽の緑チェック: engine テストは v2 契約の完全一致・境界・陽性/陰性対照を維持／音声OFFは UI 表示の前後で表明／実プレイは関係値の実際の適用まで確認。
- 次アクション: 残る内容磨き上げ（口調の汎用行、片思いの実発火率など）は再検討条件つきで保留。
