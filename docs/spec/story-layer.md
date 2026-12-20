# Spec: ストーリービート層（大筋シナリオ＋動的日常のサイクル）

- ステータス: approved（ペルソナボード Round 3 全員承認 2026-12-19。審査方式: 分離可・サブエージェント審査）
- 日付: 2026-12-19
- 親仕様: `docs/spec/scenario-engine.md`
- ループ: `docs/loop/scenario-engine.md`（L4）／ボード: `docs/loop/scenario-engine-board.md`
- owners: ユーザー（承認権者）/ エージェント（実装）

## 目的・背景

大筋のシナリオは外部（作者）が執筆し、その合間にプレイヤーの自由行動（どこに行くか・誰と話すか）と NPC の自律行動による動的な会話を挟む。一定の条件で特別なシーンやエンディングへ分岐させ、このサイクルを繰り返す。

```text
共通シーン（固定・外部執筆） → プレイヤーのゲーム体験（動的） → 共通シーン → …
                                      ↓ 条件成立
                              特別シーン / エンディング
```

本層は「どこで共通シーンへ割り込み、いつ特別シーン・エンディングへ分岐するか」の判定と進行だけを担う。台詞の生成は行わない（固定文面は作者が用意し、動的部分は既存の候補プール・選択が担う）。

## 用語

| 用語 | 意味 |
|---|---|
| Beat | 1つのシーン定義（共通シーン=fixed / 特別シーン=special / エンディング=ending） |
| StoryState | 実行状態（グローバルフラグ集合・発火済みID・Beat別の最終発火tick・終了済みか） |
| StoryRunner | Beat の判定・発火・状態管理を行う本体 |
| StoryOutcome | `fire` の結果（beat_id, kind, effects適用記録, set/clear されたフラグ, finished） |
| 共通シーン | 作者が外部で執筆した固定シーン（kind=fixed） |
| 特別シーン | 条件で割り込む希少シーン（kind=special） |
| エンディング | 物語を終了させるシーン（kind=ending） |

## スコープ（やること）

1. Beat 定義の読み込み・検証・保存形式。
2. 条件判定: M1-core の条件 DSL を再利用し、Beat 用の公開評価 API を `pool.conditions` に切り出す（既存 `evaluate_conditions` は M1-core 契約を保った薄いラッパとして維持）。
3. 優先順位と決定性: ending > special > fixed。同種は priority 降順 → id 昇順。**1 tick につき最大1件**。
4. 発火処理: 台詞行の記録、effects のプログラム適用（0〜100 clamp）、フラグの set/clear、once・cooldown 管理。
5. エンディングで終了状態にし、`step` は no-op、`run` は早期終了する。
6. シミュレータ統合: 発火 tick は日常行動を中断し Episode として記録する。StoryState は snapshot/rollback・state_dict・save_run に含める。
7. デモ: 共通シーン→日常→特別シーン→エンディングのサイクルを実際に走らせ、期待値を assert する。

## 非スコープ

- LLM によるシーン生成・台詞生成（M3 以降）。
- ゲーム（TS）側の実装・export（U-005〜U-009 の確定後）。
- プレイヤー入力の接続（ゲーム側 UI）。シミュレータでは既存の自動エージェントを使う。
- ペア単位フラグとの統合（本層のフラグはストーリー進行用のグローバル集合。U-016 は D-M5 により「台詞条件からの読み取り専用参照」として決定済み。書き込みは `set_external_flag` のみ）。
- ゲーム側のスケジューリング（いつ共通シーンを強制するか。U-017）。

## 配置とレイヤ（design で確定する方針）

- 実装は `src/scenario_engine/story/`（`beats.py` / `runner.py` / `__init__.py`）。
- 依存方向: `story → pool`（conditions / context）と `story → domain` を許可。`world → story` を許可。`pool → story`・`selection → story`・`story → world`・`story → selection` を禁止。
- `docs/architecture-rules.json` に `story` と `world` の層を design フェーズで追加する（architecture-boundaries ルールの「新規レイヤー追加時は同時更新」）。

## データ仕様（Beat JSON）

ファイル全体は `{"beats": [...], "initial_flags": [...], "external_flags": [...]}`。`beats` 以外は省略可。トップレベル・Beat 内とも未知キーは拒否する（fail-closed）。

- `initial_flags` / `external_flags`: 各0〜100件・各非空100文字以内・重複なし。初期状態のフラグと、外部（ゲーム側等）が立てる予定のフラグ宣言。
- `when` の `flags_all` / `flags_any` が参照するフラグは、`initial_flags` ∪ `external_flags` ∪ 全 Beat の `sets_flags` のいずれかに存在しなければならない（typo 検出。違反は `StoryError`）。
- 文字コードは UTF-8（BOM なし）。ファイルサイズ上限 1 MiB。存在する通常ファイルのみを読み、パス封じ込めは呼び出し側の責務。Beat 件数 0〜500。
- JSON 解析の `RecursionError`（深いネスト）は `StoryError` に包む。`NaN` / `Infinity` は全数値フィールドで拒否する（`json.loads` が既定で受理するため明示的に検査）。
- 文字列はデータとしてのみ扱い、eval / exec / シェルへ渡さない。

| フィールド | 型 | 既定 | 制約 |
|---|---|---|---|
| id | str | 必須 | 非空・空白のみ不可・100文字以内・全体で一意 |
| kind | str | 必須 | `fixed` / `special` / `ending` のみ |
| when | dict | {} | 条件 DSL。未知キー・型不正は `StoryError`（`CandidateError` を包む） |
| participants | list[str] | [] | 0〜8件。重複なし・各非空100文字以内。先頭=`a`、2人目=`b` |
| once | bool | true | 厳格な bool（0/1 は不可） |
| cooldown | int | 0 | 0〜10000。bool 不可。`once=false` の再発火間隔 |
| priority | int | 0 | -10000〜10000。bool 不可 |
| lines | list[dict] | [] | 0〜50行。各行 `{"speaker": str, "text": str}`。speaker は非空100文字以内（`narrator` またはキャラID）、text は非空2000文字以内 |
| effects | list[dict] | [] | 0〜50件。各行 `{"from","to","axis","delta"}`。from/to は participants に含まれるID、axis は非空100文字以内、delta は bool 不可の int で -1000〜1000 |
| sets_flags | list[str] | [] | 0〜50件。各非空100文字以内・重複なし |
| clears_flags | list[str] | [] | 同上。sets_flags と同一フラグを含む場合は `StoryError` |

- `when` で `a` を使う場合は participants 1人以上、`b` を使う場合は2人以上を要求する。`all_participants_here` は participants 1人以上を要求する（読み込み時に一括検証）。
- `when.relationship` の from/to は任意のキャラIDを許す（全体の関係値を参照できる）。一方 `effects` の from/to は participants 所属を読み込み時に検証する（参照整合）。この非対称は意図的（条件は参照、効果は変更のため）。
- `lines` の speaker は読み込み時は非空文字列のみ検証し、キャラ集合との照合は `world` 実行時に行う。未知の speaker で発火した場合は `StoryError` とし、黙って捨てない。
- `cooldown` の判定式は `tick - last_fired >= cooldown`（M1-core と同一。残り0は可）。

## 例外

- `StoryError(ValueError)`: 読み込み・検証・状態遷移の失敗。
- 条件 DSL 由来の例外は `ConditionError` に限らず親の `CandidateError` も含めて、Beat の位置（`beats[i]`）付きで `StoryError` に包む（`raise ... from e`）。
- `fire` の例外: 未知 Beat ID は `KeyError`。終了後・once 済み・cooldown 未経過・条件不成立は `StoryError`（下記）。
- エラーメッセージに生データ全文・絶対パス・秘密情報を含めない。
- Beat の lines や context は Episode・state_dict・save_run に保存され得る。秘密情報を Beat データやキャラ設定に書かない（`.agents/rules/security.md`）。

## 評価順序と終端規則

1. `finished` が true なら `next_beat` は常に None。
2. 1 tick につき最大1件。発火したら他の Beat は評価しない。
3. `ending` で条件成立 → 発火し `finished = true`。
4. `special` で条件成立 → 発火。
5. `fixed` で条件成立 → 発火。
6. どれも無ければ None（日常シミュレーションを継続）。

- 同種の順序は priority 降順 → id 昇順（決定的）。
- `once=true` は発火で `used` に入り再発火しない。`once=false` は `tick - last_fired >= cooldown` を満たせば再発火できる。`ending` は `once=false` でも `finished` により再発火しない。
- `next_beat` は状態を変更しない（純粋判定）。状態変更は `fire` のみ。
- `fire(beat_id)` は適用前に再検証する（TOCTOU 対策。next_beat の結果はヒントであり必須ではない）:
  - 未知ID → `KeyError`
  - `finished` 済み / `once=true` で発火済み / cooldown 未経過 / 条件不成立 → `StoryError`
  - 戻り値は `StoryOutcome`。
- `StoryState = {flags: set[str], used: set[str], last_fired: dict[str, int], finished: bool}`。
- `sets_flags` と `clears_flags` の適用順は **clears → sets**（両者に同一フラグは読込時に拒否されるため防御的規則）。

## 条件 DSL の再利用とコンテキスト写像

`pool.conditions` に participants を受け取る公開評価関数を切り出し、Beat はそれを利用する。`ConditionContext` は `WorldSimulator` 統合時に次のように写像する:

| フィールド | world での値 |
|---|---|
| feelings | `sim.feelings` の写し（読み取り専用） |
| place | プレイヤー役の現在地（プレイヤーがいなければ空文字）。`place_any_of` はこの値（participants の居場所ではない） |
| time_label | `sim.slot_label`（時間帯名のみ） |
| flags | story のグローバルフラグ集合（ペア単位フラグは含めない） |
| participants_here | プレイヤーと同じ場所にいるキャラ集合（プレイヤーを含む。いなければ空） |
| last_event_kind | 直前に記録された Episode の kind（無ければ None） |
| tick | `sim.tick_count` |

- `relationship` の参照先が feelings に無い場合は不成立（既存 DSL と同じ）。キャラIDの typo は静かに不成立になるため、ゲーム側 pack の検証で照合する（U-020）。

## シミュレータ統合

- `WorldSimulator(..., story: StoryRunner | None = None)`。
- 判定は各 `step` の先頭（エージェント行動・RNG 消費・tick 加算の前）。
- 発火 tick の処理: `fire` で effects を適用しフラグ・`used`・`last_fired` を更新 → Episode を1件記録（kind=Beat の kind、participants=Beat の participants、witnesses=同じ、place=上記 place、summary=`<kind>: <id>`、dialogue=Beat の lines、effects=適用記録、flags=sets されたフラグ）→ `tick_count += 1` → 日常行動は行わず、その Episode を返す。失敗時は既存の snapshot/rollback で story 状態も巻き戻る。
- effects の適用は注入された適用関数に委譲する。world 統合では world のゲート付き適用（恋愛軸の双方向ゲート等）を使い、story 単体では `domain.relationships.apply_effects` による clamp のみを行う。story 層は clamp を再実装しない。
- Beat の lines は固定文面のため演出書き換え（line_writer）を通さない。
- 割り込みの表明は `sim.agents[*].calls` が増えないことで行う。
- `StoryState` は `_snapshot` / `_restore` に含め、失敗時は Beat 発火も巻き戻す。
- `state_dict` と `save_run` に story 状態（flags / used / last_fired / finished）を含める。`/api/reset` は orchestrator 再生成のため story も初期化される。
- 発火 tick はエージェント（LLM役を含む）を呼ばない。

## 受け入れ基準

| ID | シナリオ | Given | When | Then | 具体値／期待値 |
|---|---|---|---|---|---|
| AC-06 | エンディング優先と多重ending | ending(id=z,p=0) と fixed(id=a,p=999)。別ケース: ending(id=b,p=5) と special(p=999)。ending(id=b,p=5)・ending(id=a,p=5) | 判定 | ending のみ返り終了 | 返却 id=z。ending vs special でも ending。多重時は id=a（同p は id昇順）。`finished=true`、used={該当のみ}、以後 None |
| AC-07 | 優先順位 | special(p=0) と fixed(p=999)。同種 p=5(id=b)・p=5(id=c)・p=10(id=z) | 判定 | special が返る。同種は p降順→id昇順 | 順に z, b, c |
| AC-08 | 条件不成立 | 条件未達（relationship のキー欠測を含む） | next_beat | None かつ状態不変・例外なし | flags/used/last_fired/finished/tick が判定前と一致 |
| AC-09 | 数値はプログラム | delta +20 で 90、delta -20 で 10。delta=True の Beat | 発火/読込 | 上端/下端で止まる。bool は読込拒否 | 100 / 0 / `StoryError`。story 層は LLM アダプタを import しない |
| AC-10 | 決定性 | 同一初期状態・同一 Beat 集合（入力順の逆転版も） | 各回独立ランナーで next_beat→fire を交互に N 回 | 完全一致 | priority 同値は id昇順。判定前後で状態不変 |
| AC-11 | 外部入力検証 | 1 MiB ちょうど/＋1、500/501件、BOM、深ネスト、未知キー、重複ID、kind不正、id空/101文字、participants 8/9、lines 50/51、text 2000/2001、effects 50/51、flags 50/51、priority ±10000/±10001、cooldown 0/10000/10001、once の 0/1、delta ±1000/±1001、NaN/Infinity、participants外のfrom、b参照で1人、a参照で0人、未宣言フラグ参照、when未知キー | 読込 | 上限ちょうどは可、超過・不正は拒否 | `StoryError`（when は位置付き。`CandidateError` も包む） |
| AC-12 | シミュレータ統合 | Beat 発火 tick | step | 日常を中断し Episode 1件のみ記録 | 日常 Episode なし、tick +1、`agents[*].calls` 不変、participants/witnesses/summary/effects/flags が定義どおり |
| AC-13 | サイクルデモ | 共通→日常→特別→エンディング | デモ実行 | 内部 assert | 最終行 `DEMO OK: fixed=<n> special=<n> ending=<n> ticks=<n>` に完全一致。成功 exit 0 / 失敗 exit 1 |
| AC-14 | 終端後の振る舞い | ending 発火後 | step / run | step は [] で tick 不変。run は早期終了し、それまでの Episode を返す | 終了後の tick 数が増えない |
| AC-15 | once/cooldown | once=false・cooldown=2 の常時成立 Beat。once=false の ending | 連続 tick | 発火間隔が2以上（cooldown=1 なら間隔1も可）。ending は1回のみ | `last_fired` が記録される |
| AC-16 | snapshot/rollback | Beat 発火 tick 内で適用関数が例外 | step | StoryState も巻き戻り、例外は伝播する | used/flags/last_fired/finished が発火前と一致 |
| AC-17 | 保存とフラグ | sets_flags と clears_flags に同一フラグ。発火後に state_dict/save_run。保存→復元→cooldown | 読込/保存 | 読込は拒否。保存に story 状態。復元後も cooldown が維持 | `StoryError` / JSON の story キーに flags/used/last_fired/finished |
| AC-18 | fire 契約 | 未知ID、終了後、once 済み、cooldown 未経過、条件不成立 | fire | 順に `KeyError`, `StoryError`×4 | 通常時は `StoryOutcome` |

## 未決事項

- U-016（2026-12-20 決定・D-M5）: story のグローバルフラグは台詞条件から読み取り専用で参照する（書き込みは `set_external_flag` のみ）。双方向の統合やフラグ集合の一本化は非スコープ。
- U-017: ゲーム側で共通シーンをいつ強制するか（ミッション境界か、フィールド滞在日数か）。blocks: ゲーム実装。
- U-018（2026-12-20 決定）: participants が空の Beat は誰の記憶（witnessed/heard）にも入れない。Episode としては本文・state_dict に残る（narrator の記録）。B（player のみ目撃）は明示 witnesses フィールドの追加、または本文既定をプレイヤー POV にする時点で再検討する。C（全員）は不採用（記憶分離と fail-open のため）。詳細は `docs/tasks/scenario-polish/decisions.md` の D-U018。
- U-019: Beat JSON の将来拡張（schema_version か拡張名前空間か）。blocks: 次フィールド追加時。
- U-020: ゲーム側 pack のキャラID・軸の照合方法（story 層は feelings 欠測を静かに不成立にする）。blocks: ゲーム実装。
