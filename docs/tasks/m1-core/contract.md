# M1-core 契約（公開API・例外・決定性・検証）

正本は本ファイル。実装はこの契約に従い、テストは契約の各項を表明する。

## 1. 配置とレイヤ

| モジュール | 層 | 依存してよい相手 |
|---|---|---|
| `pool/candidate.py` | pool | 標準ライブラリのみ |
| `pool/context.py` | pool | 標準ライブラリのみ |
| `pool/conditions.py` | pool | candidate, context |
| `pool/pool.py` | pool | candidate, context, conditions |
| `pool/effects.py` | pool | domain.relationships, candidate |
| `pool/pending.py` | pool | 標準ライブラリのみ |
| `selection/policy.py` | selection | 標準ライブラリのみ（自前 `Selectable` Protocol） |

- `domain` は pool/selection を import しない。`pool` は selection を import しない。`selection` は pool を import しない（`docs/architecture-rules.json` に selection→pool 禁止を追加済み）。
- `world/` は本増分では変更しない。

## 2. 公開型

### Candidate（`pool/candidate.py`）

| フィールド | 型 | 既定 | 制約 |
|---|---|---|---|
| id | str | 必須 | 非空・空白のみ不可・最大100文字 |
| participants | list[str] | 必須 | 1〜4件・重複なし・各非空最大100文字（件数上限は `pool.candidate.PARTICIPANTS_MAX`。1〜2件の既存データはそのまま有効） |
| lines | list[dict] | 必須 | 1〜50行。各行 `{"speaker": str, "text": str}`。speaker は位置トークン `"a"`〜`"d"`（participants の人数まで）/ `"narrator"` / participants のID。text 非空最大2000文字 |
| location | str \| None | None | 非空最大200文字 |
| time_window | list[str] \| None | None | 非空・重複なし・各最大100文字 |
| conditions | dict | {} | 下記 DSL。未知キー拒否 |
| effects | dict[str, int] | {} | 軸キー非空・int（bool不可）・絶対値1000以下・最大50件 |
| effects_reverse | dict[str, int] | {} | 同上（b→a 方向） |
| sets_flags | list[str] | [] | 重複なし・各非空最大100文字・最大50件 |
| cooldown | int | 0 | 0〜10000・bool不可 |
| used_count | int | 0 | 0以上・bool不可 |
| max_uses | int \| None | None | None=無制限。指定時は1〜10000・bool不可 |
| tags | list[str] | [] | 重複なし・各非空最大100文字・最大20件 |
| slot | str | "field_talk" | 非空最大100文字。エンジンは解釈しないメタデータ（ゲーム側の発火カテゴリ） |
| status | str | "active" | `"active"` / `"disabled"` / `"retired"` のみ |
| weight | int | 1 | 1〜1000・bool不可 |

- participants の先頭を `a`、2人目を `b`、3人目を `c`、4人目を `d` とする。位置トークン `b`/`c`/`d` を参照する場合は、それぞれ participants が 2/3/4 人以上必要（違反は `CandidateError`）。`a` は1人以上。
- `to_dict()` は全フィールドを返し、`from_dict()` と往復可能。`from_dict()` は未知フィールドを拒否する（`CandidateError`）。

### ConditionContext（`pool/context.py`）

| フィールド | 型 | 既定 |
|---|---|---|
| feelings | dict[tuple[str, str, str], int] | {} |
| place | str | "" |
| time_label | str | "" |
| flags | set[str] | set() |
| participants_here | set[str] | set() |
| last_event_kind | str \| None | None |
| tick | int | 0 |

### Conditions DSL（`pool/conditions.py`）

全条件は AND。`{}` は常に成立。比較はすべて両端を含む。`a`/`b` は participants の先頭/2人目。

| キー | 値の形 | 評価 |
|---|---|---|
| relationship | `{"from","to","axis"}` 必須＋`"min"`/`"max"` の少なくとも一方（bool不可の int 0〜100、min<=max） | from/to は `"a"`/`"b"` またはキャラID。`feelings[(from,to,axis)]` が存在し、min<=値<=max。**欠測は不成立** |
| place_any_of | 非空 list[str] | `ctx.place` がいずれかに一致 |
| time_any_of | 非空 list[str] | `ctx.time_label` がいずれかに一致 |
| flags_all | 非空 list[str] | `ctx.flags` がすべて含む |
| flags_any | 非空 list[str] | `ctx.flags` と1つ以上共通 |
| all_participants_here | bool | `true` は `set(candidate.participants) ⊆ ctx.participants_here`、`false` はその否定（全員同席していない） |
| last_event_kind | 非空 str | `ctx.last_event_kind` と一致 |
| min_tick | bool不可の int 0以上 | `ctx.tick >= 値` |

未知キー・値の型不正・空リストは `ConditionError`。

- `pool.conditions` の公開 API: `validate_condition_set(conditions, participants)` / `evaluate_condition_set(conditions, participants, ctx)`（participants を明示）。既存 `validate_conditions` / `evaluate_conditions` は同挙動の互換ラッパとして維持する。`a`/`b`/`c`/`d` 参照はそれぞれ participants が 1/2/3/4 人以上を要求する（違反は `CandidateError`）。

## 3. 例外

| 例外 | 派生 | 発生源 |
|---|---|---|
| `CandidateError` | ValueError | 候補・プール・入力JSONの検証失敗 |
| `ConditionError` | CandidateError | 条件 DSL の不正 |
| `SelectionError` | ValueError | 選択ポリシーの引数不正（weight/null_weight/重複ID） |

- `PendingQueue` は未知IDで `KeyError`、不正 status・遷移で `ValueError`。
- `CandidatePool.mark_used` の未知IDは `KeyError`。
- `load_candidates` は `OSError` / `JSONDecodeError` / `UnicodeDecodeError` / `RecursionError` を `CandidateError` に包む（`raise ... from e`）。
- `PendingQueue.enqueue` は context が dict でない・reason が非空文字列でない・語彙指定時に reason が語彙外の場合 `ValueError`。`PendingQueue.from_state` の検証失敗は `ValueError`。
- `Selectable.id` は非空文字列（違反は `SelectionError`）。rng は呼び出し可能な `random()` を持つこと（違反は `SelectionError`）。
- `apply_candidate_effects` は candidate/feelings の型不正、feelings の既存値が int でない場合 `CandidateError`。
- `CandidatePool.add` は Candidate 以外・重複IDを `CandidateError`。`filter_explained` は ctx が ConditionContext でない・limit が bool・participants が集合でない/空/非文字列要素の場合 `CandidateError`。

## 4. 外部入力の検証（`load_candidates`）

- 引数: `path: str | Path`。存在する通常ファイルのみ（非ファイル・不在は `CandidateError`）。サイズ上限 1 MiB。文字コードは UTF-8（BOM なし）を正とし、BOM 付きは `CandidateError`。
- JSON は `{"candidates": [...]}` のオブジェクトのみ。未知のトップレベルキーは拒否。
- 件数 0〜1000。重複IDは拒否（`CandidatePool` 構築時も拒否）。
- Candidate 内の未知フィールド・型不正・上限超過は拒否。bool を int とみなさない。
- パス封じ込めは呼び出し側の責務（サーバ等は許可ディレクトリを解決してから渡す）。読込は読み取りのみ。
- `load_candidates` は `pool/pool.py` に置き、`scenario_engine.pool` から公開する。戻り値は `list[Candidate]`。

## 5. CandidatePool（`pool/pool.py`）

| API | 契約 |
|---|---|
| `CandidatePool(candidates=())` | 重複ID・型不正は `CandidateError` |
| `add(candidate)` | 同上 |
| `get(id)` | 無ければ None。返り値は深いコピー |
| `all()` | ID昇順の深いコピーのリスト |
| `filter(ctx, *, limit=10)` | `filter_explained(...).selected` |
| `filter_explained(ctx, *, limit=10, participants=None)` | `FilterResult` |
| `mark_used(id, tick)` | 内部の `used_count += 1` と最終使用tick更新。tick は0以上の int（bool不可、違反は `CandidateError`）。返り値は深いコピー |
| `last_used(id)` | 無ければ None |
| `to_state()` | 実行状態の辞書（下記） |
| `from_state(data)` | 外部入力を検証して一括適用（下記） |

- `FilterResult`（frozen dataclass）: `selected: list[Candidate]`（深いコピー）/ `rejected: dict[str, str]` / `truncated: list[str]`。
- `limit` は 1〜50。範囲外は `CandidateError`。
- 1候補の評価順: **status → location → time_window → conditions → used_up → cooldown**。
- 除外理由: `status:<値>` / `location:<現在地>` / `time_window:<現在時間>` / `conditions` / `used_up:<used_count>/<max_uses>` / `cooldown:<残り>`。
- used_up: `max_uses` が設定され `used_count >= max_uses` なら除外（不変条件2の「使用済み」）。
- cooldown: 未使用は可。`ctx.tick - last_used >= cooldown` なら可（**残り0は可、残り1は不可**）。
- 並び: 対象を ID昇順で評価し、先頭から `limit` 件を selected。あふれた対象IDは `truncated`（ID昇順）。`rejected` も ID昇順。
- limit は安全上限。プール設計は有効候補が 5〜10 件に収まることを目標とし、超過時は truncated に記録される（先頭優先は既知の制約）。
- `participants`（`AbstractSet[str]` 相当・省略可）: 指定時は候補の participants 集合がこれと**等しい**ものだけを評価対象にする（ペア会話で別ペア候補が limit を埋めない）。非集合・空集合・非文字列要素は `CandidateError`。対象外は評価前に除外し、`rejected` には含めない。
- `participants_mode`（省略可・既定 `"exact"`）: `"subset"` は候補の participants が指定集合の部分集合、`"superset"` は指定集合を含むもの。不正値は `CandidateError`。`participants` 未指定時の既定は `"exact"`。
- `to_state`: `{"candidates": {id: {"used_count": int, "last_used": int | None}}}`（ID昇順）。
- `from_state`（instance method）: 辞書・未知キー拒否・ID集合の完全一致・`used_count` は0以上の int（bool不可）・`last_used` は None または0以上の int（bool不可）・`last_used is not None ⇒ used_count > 0`（逆は許容）。違反は `CandidateError`（メッセージはフィールドパスのみ）。全検証後に一括適用し、失敗時は状態不変。
- 永続化は M1 非スコープ（メモリのみ。保存形式は U-003）。`to_state` / `from_state` は実行状態の受け渡し用で、候補定義そのものは含めない。

## 6. PendingQueue（`pool/pending.py`）

- `PendingQueue(max_items: int | None = None, *, reason_vocabulary: Collection[str] | None = None)`:
  - `max_items=None` は上限なし（M1 互換）。指定時は 1〜10000 の int（bool不可、違反は `ValueError`）。
  - `reason_vocabulary` は keyword-only。要素は非空文字列。指定時は `enqueue` と `from_state` の両方で reason の所属を検証する。
- `enqueue(context: dict, reason: str) -> dict | None`: `{"id": 連番(int, 1始まり), "context": 深いコピー, "reason": str, "status": "pending"}`。`max_items` 指定時に満杯なら最古の解決済み（approved/rejected）を1件退避し、それでも満杯なら `dropped += 1` して None。
- `dropped -> int`（property）: 上限超過で捨てた件数。
- `items(status=None) -> list[dict]`: ID順の深いコピー。status は None または `"pending"`/`"approved"`/`"rejected"`（他は ValueError）。
- `resolve(item_id, status) -> dict`: status は `"approved"` / `"rejected"` のみ。pending からのみ遷移可（他は ValueError、未知IDは KeyError）。
- `to_state() -> dict`: `{"next_id": int, "items": [entry...], "dropped": int}`（items は ID順の深いコピー）。
- `from_state(data)`: 辞書・未知キー拒否・items は `min(max_items or 10000, 10000)` 件以下・item の既知キー `{"id","context","reason","status"}` のみ・id は1以上の int で一意・status は3値・reason は語彙指定時の所属・context は `{"pair": [str, str], "reason": str, "tick": int}`（pair は昇順の異なる2ID、各文字列200文字以内、context.reason は item.reason と一致、tick は0〜10^9、未知キー拒否）・pending 内の `(pair, reason)` 一意・`next_id` は最大 id+1 以上（上限10^9）・`dropped` は0〜10^9 の int。違反は `ValueError`（メッセージはフィールドパスのみ）。全検証後に一括適用し、失敗時は状態不変。
- **プールへの自動追加はしない**（人が承認した後に呼び出し側が `pool.add` する。不変条件7）。
- 永続化は M1 非スコープ（メモリのみ）。`to_state` / `from_state` は実行状態の受け渡し用。メモリ上に items 上限超の項目がある場合の保存復元は不可（既知の制約）。

## 7. Selection（`selection/policy.py`）

- `Selectable` Protocol: `id: str`, `weight: int`。
- `SelectionResult = str | None`（M1）。LLM の `{id, reason}` / `{id: null}` JSON への変換は M2 のアダプタ責務。
- `SelectionPolicy` Protocol: `select(candidates: Sequence[Selectable], context: Mapping | None = None) -> SelectionResult`。
- `WeightedRandomPolicy(rng: random.Random, null_weight: float = 0.0)`:
  - rng は注入必須（内部で生成しない）。
  - 候補は ID昇順に正規化。weight は bool不可の int 1〜1000、違反は `SelectionError`。ID重複も `SelectionError`。
  - null_weight は bool不可の int または float を受ける（内部で float 化）。非有限・負値は `SelectionError`。
  - **空列は rng を消費せずに `None` を返す**（例外にしない）。
  - 1件以上のときは**常に rng を1回消費する**（候補1件・null_weight 0 でも）。
  - `total = Σweight + null_weight`。`draw = rng.random() * total` を ID昇順の累積で引く。null 側なら None。
  - 戻り値は候補に存在する ID か None（それ以外を返さない）。

## 8. effects（`pool/effects.py`）

- `apply_candidate_effects(candidate, feelings) -> list[dict]`。
- **`feelings` をその場で更新し**（破壊的）、適用記録を返す（before/after は記録用）。
- `effects` または `effects_reverse` が非空の場合、participants はちょうど2人。違反は `CandidateError`。
- `effects` は `(a, b, axis)`、`effects_reverse` は `(b, a, axis)` に適用。
- 現在値は `feelings.get(key, DEFAULT_RELATIONSHIP=50)`。clamp は `domain.relationships.apply_effects` に委譲し、再実装しない。
- 戻り値: `{"from","to","axis","delta","before","after"}` のリスト。順序は effects の軸キー昇順 → effects_reverse の軸キー昇順。
- `sets_flags` は適用しない（呼び出し側が `ctx.flags` を更新する）。

## 9. 決定性

- 乱数は `random.Random` の注入のみ。pool は乱数を使わず、selection だけが rng を受ける。
- 正準順序は ID昇順。dict の反復順に依存しない。
- テストは「同seedで同一列」「異なるseedで列が変わる（複数seedの列集合が2種類以上）」「rng の状態が進む」の3点を表明する。

## 10. AC とテストの対応

テスト名は契約の識別子。ファイルは `tests/test_pool.py` / `tests/test_selection.py`。

| AC / 契約 | テスト名 |
|---|---|
| AC-02 | test_空プールはフィルタでも空 / test_候補が無いときの接続_空フィルタから保留キューへ / test_保留キュー_プールへ自動追加しない |
| AC-05 | test_フィルタ_クールダウン境界_残0は可で残1は不可 / test_フィルタ_混合集合で冷却中だけ除外される |
| used_count | test_フィルタ_statusと使用回数で除外される / test_mark_used_使用回数と最終使用tickを更新する |
| 条件評価 | test_条件の関係値範囲_下端と上端は含み外側は外れる / test_条件の決定表_場所と時間窓とフラグと直前イベント / test_条件_全員同席とmin_tickの境界 / test_関係値の欠測は条件不成立 |
| 候補検証 | test_候補のJSON往復と未知キー拒否 / test_候補の型検証_境界と不正値 |
| フィルタ境界 | test_フィルタ_条件と場所と時間窓で絞り込む / test_フィルタ_上限で切り捨てが記録される / test_フィルタ_除外理由がID昇順で記録される / test_フィルタ_limitの境界_1と50は可で0と51は拒否 |
| プール境界 | test_mark_used_未知IDはKeyError / test_プールのアクセサは内部状態を露出しない |
| 保留キュー | test_保留キュー_記録と解決 / test_保留キュー_不正遷移と未知IDとstatusフィルタ |
| 外部入力 | test_load_candidates_正常読込 / test_load_candidates_外部入力の検証 |
| 選択境界 | test_空列はNoneでrngを消費しない / test_単一候補はそれを返す / test_不正な重みはSelectionError / test_不正なnull_weightはSelectionError / test_重複IDはSelectionError / test_戻り値は候補のIDかNone |
| 選択決定性 | test_同seedは同一列_異seedは異なる列 / test_rngが消費される / test_入力順に依存せずID昇順で正規化される |
| 重み | test_重みが大きい候補が選ばれやすい / test_null_weightでNoneが返り得る |
| effects | test_効果の適用_clampと方向と順序 / test_効果の適用_1人では拒否される |
| DSL 検証 | test_条件DSLの不正_未知キーと空リストと型不正 / test_関係値条件の不正_minがmaxより大きいと拒否 / test_関係値条件の不正_boolは拒否 / test_b参照は2人未満で拒否 |
| プール検証 | test_プール_add_重複IDと非Candidateは拒否 / test_フィルタ_limitのboolは拒否 / test_フィルタ_ctxの型不正は拒否 |
| 外部入力上限 | test_load_candidates_サイズ上限ちょうどは可で超過は拒否 / test_load_candidates_1000件は可で1001件は拒否 / test_load_candidates_深いネストはCandidateError |
| 保留キュー検証 | test_保留キュー_enqueueの型検証 |
| 選択検証 | test_選択_rngにrandomが無いとSelectionError / test_選択_idが非文字列または空ならSelectionError |
| effects 検証 | test_効果の適用_型不正はCandidateError / test_効果の適用_既存値が非intはCandidateError |

## 11. demo（`scripts/pool_demo.py`）

- 非eスポーツの小さなパック（例: 放課後のミステリ部）を内蔵し、seed固定で決定的に動く。
- filter → select → effects 適用 → mark_used → pending 記録の一連を通す。
- 内部で期待値を assert する。成功時は最終行に `DEMO OK: selected=<n> pending=<n> effects=<n>` を出力して exit 0、失敗時は exit 1。
