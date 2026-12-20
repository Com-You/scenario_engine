# Design: ストーリービート層

- ステータス: approved（設計審査 全4ペルソナ承認 2026-12-19。審査方式: 分離可・サブエージェント審査）
- 対応 spec: `docs/spec/story-layer.md`（approved）
- ループ: `docs/loop/scenario-engine.md`（L4）／ボード: `docs/loop/scenario-engine-board.md`
- 関連: `docs/tasks/m1-core/contract.md`（条件 DSL・例外の水準）、`src/scenario_engine/world/sim.py`（統合先）

## 目的

外部執筆の大筋（共通シーン）と動的日常を交互に進行させ、条件で特別シーン・エンディングへ分岐させる判定・状態層を設計する。LLM は使わない。

## モジュール構成と依存

```text
src/scenario_engine/story/
  __init__.py   公開APIの集約（__all__）
  beats.py      StoryError / StoryLine / StoryEffect / Beat / BeatPack / load_beat_pack
  runner.py     StoryState / StoryOutcome / EffectApplier / clamp_applier / StoryRunner
scripts/story_demo.py   エンドツーエンドのデモ（driver）
```

- `beats.py` → 標準ライブラリのみ。
- `runner.py` → `beats`、`pool.context`、`pool.conditions`、`domain.relationships`。
- `story` → `world` / `selection` への依存なし。`world` → `story` は可。`scripts/story_demo.py` は driver として story と world の両方を使ってよい。

## pool.conditions の公開 API（M1-core 契約は維持）

```python
def validate_condition_set(conditions: Mapping, participants: Sequence[str]) -> None
def evaluate_condition_set(
    conditions: Mapping, participants: Sequence[str], ctx: ConditionContext
) -> bool
# 既存の validate_conditions / evaluate_conditions は同シグネチャの薄いラッパとして維持
```

- `a` = `participants[0]`、`b` = `participants[1]`。`a` 参照は1人以上、`b` 参照は2人以上を要求する（既存の検証を共通化）。
- Beat は `runner.py` 側で `beat.conditions` と `beat.participants` を渡す。`pool` は `Beat` を知らない（`pool → story` 禁止と整合）。

## 公開型（beats.py）

```python
class StoryError(ValueError): ...


@dataclass(frozen=True)
class StoryLine:
    speaker: str
    text: str


@dataclass(frozen=True)
class StoryEffect:
    from_id: str
    to_id: str
    axis: str
    delta: int


@dataclass(frozen=True)
class Beat:
    id: str
    kind: str
    conditions: Mapping[str, object]  # JSON の "when" に対応
    participants: tuple[str, ...]
    once: bool
    cooldown: int
    priority: int
    lines: tuple[StoryLine, ...]
    effects: tuple[StoryEffect, ...]
    sets_flags: frozenset[str]
    clears_flags: frozenset[str]


@dataclass(frozen=True)
class BeatPack:
    beats: tuple[Beat, ...]
    initial_flags: frozenset[str]
    external_flags: frozenset[str]


# beat_ids は派生プロパティ（to_dict には含めない）
```

- JSON の `"when"` は `conditions` に写像し、`to_dict` で `"when"` に戻す（往復をテストで表明）。
- JSON effects の `"from"` / `"to"` は `from_id` / `to_id` に写像する。
- `Beat.from_dict(data, *, index)` / `BeatPack.from_dict(data)` / `BeatPack.to_dict()`。
- `load_beat_pack(path)`: 通常ファイルのみ・1 MiB 上限・UTF-8（BOM 拒否）・`OSError` / `UnicodeDecodeError` / `RecursionError` は `StoryError` に包む・`json.loads(..., parse_constant=...)` で NaN/Infinity を拒否・パス封じ込めは呼び出し側の責務。

## フラグ宣言の検証

- `initial_flags` と `external_flags` の重複は `StoryError`。
- `when` の `flags_all` / `flags_any` が参照するフラグは「`initial_flags` ∪ `external_flags` ∪ 全 Beat の `sets_flags`」に存在すること。
- `clears_flags` は spec どおり宣言集合の検証をしない（空振りは無害。typo 検出は U-020 のゲーム側 pack 検証で扱う）。
- `initial_flags` は `StoryRunner.__init__` で `StoryState.flags` の初期値になる。`restore` は保存状態を正とし、`initial_flags` を再適用しない。
- `external_flags` は `StoryRunner.set_external_flag(flag)` でのみ立てる。宣言外は `StoryError`。冪等（既存なら無変化）。終了後も呼べるが条件判定には影響しない。フラグ集合を直接外から変更する API は公開しない。

## StoryState（runner.py）

```python
@dataclass(frozen=True)
class StoryState:
    flags: frozenset[str]
    used: frozenset[str]  # 発火した全 Beat（once か否かを問わない）
    last_fired: Mapping[str, int]  # 内部は MappingProxyType
    finished: bool
```

- 不変条件（`from_dict` / `restore` で必ず検証）:
  - `set(last_fired) == set(used)`
  - `used ⊆ pack.beat_ids`
  - `flags ⊆ initial_flags ∪ external_flags ∪ 全 Beat の sets_flags`
  - `flags`・`used` の件数はそれぞれ宣言集合以下、`last_fired` の値は 0〜10^9 の int（bool不可）
  - `finished=True ⇔ used` に `kind=ending` の Beat が1つ以上（両方向）
- `to_dict()`: `{"flags": sorted list, "used": sorted list, "last_fired": {id: tick}, "finished": bool}`（順序はソート固定）。
- `from_dict(data, *, pack: BeatPack) -> StoryState`: 型・未知キー・上記不変条件を検証し、違反は `StoryError`。
- `state` プロパティは `last_fired` をコピーした新しい `StoryState` を返す（内部参照を露出しない）。
- `StoryRunner.restore(state)`: `StoryState` であることと pack に対する不変条件を再検証し、成功時のみ差し替える。違反は `StoryError`。自己生成の snapshot に対しては例外を出さない。

`used` の意味は「発火した全 Beat」。`next_beat` は `once=True` のときだけ `used` を除外に使う。AC-06 の `used={該当のみ}` は単発の一回目を指し、`once=false` の再発火は `used` に残り続ける。

## StoryOutcome（runner.py）

```python
@dataclass(frozen=True)
class StoryOutcome:
    beat_id: str
    kind: str
    effects: tuple[dict, ...]  # 各記録は {"from","to","axis","delta","before","after"}
    flags_set: tuple[str, ...]  # ソート順
    flags_cleared: tuple[str, ...]  # ソート順
    finished: bool
```

## EffectApplier

```python
EffectApplier = Callable[[str, str, str, int], dict]  # (from_id, to_id, axis, delta) -> record


def clamp_applier(feelings: MutableMapping[tuple[str, str, str], int]) -> EffectApplier:
    """domain.relationships.apply_effects で clamp し feelings を更新する既定適用関数。"""
```

- 記録 dict のキーは `{"from","to","axis","delta","before","after"}` に固定（`clamp_applier` と world の適用関数で同一契約）。
- `feelings` にキーが無い場合は既定値 50（既存 `WorldSimulator.feeling` と同じ）。
- `clamp_applier` は適用のたびに feelings を更新する。適用中に例外が起きた場合の feelings の部分更新は許容し、巻き戻しは呼び出し側の責務とする（world は snapshot で戻す）。

## StoryRunner

```python
class StoryRunner:
    def __init__(self, pack: BeatPack) -> None
    @property
    def state(self) -> StoryState
    def next_beat(self, ctx: ConditionContext) -> Beat | None
    def fire(
        self,
        beat_id: str,
        ctx: ConditionContext,
        *,
        apply_effect: EffectApplier | None = None,
        known_speakers: Collection[str] | None = None,
    ) -> StoryOutcome
    def set_external_flag(self, flag: str) -> None
    def restore(self, state: StoryState) -> None
```

- `next_beat(ctx)` は純粋（状態を変更しない）:
  1. `finished` なら None。
  2. `once=True` で `used` 済みを除外。
  3. `last_fired` にあり `ctx.tick - last < cooldown` を除外（`last_fired` に無ければ cooldown 判定なし）。
  4. `evaluate_condition_set(beat.conditions, beat.participants, ctx)` で絞る。
  5. `(kind優先度, -priority, id)` の全順序で先頭を返す。
- `fire(beat_id, ctx, ...)` は適用前に再検証する（TOCTOU 対策）:
  1. 未知ID → `KeyError`
  2. `finished` / `once` 済み / cooldown 未経過 / 条件不成立 → `StoryError`
  3. `known_speakers` 指定時、`lines` の speaker（`narrator` 以外）が集合に無い → `StoryError`。`None` は検証スキップ（単体利用時）。
  4. effects があるのに `apply_effect` が None → `StoryError`
  5. effects を `apply_effect` で順に適用。適用中の例外は伝播し、**StoryState は更新しない**
  6. フラグ更新（clears → sets）、`used`・`last_fired[beat_id] = ctx.tick` を更新、ending なら `finished = True`
  7. `StoryOutcome` を返す

## world 統合（WorldSimulator）

- コンストラクタ: `WorldSimulator(..., story: StoryRunner | None = None)`。
- `step()`: `story.state.finished` なら即 `[]` を返す（snapshot 不要）。それ以外は既存どおり snapshot → `_step_inner` → 失敗時 restore。
- `_step_inner()` の先頭（エージェント行動・RNG・tick 加算の前）:
  1. `ctx = self._story_context()`
  2. `beat = self.story.next_beat(ctx)`
  3. beat があれば発火前検証: `set(beat.participants) ⊆ self.characters`、各 effect の `from_id`/`to_id` が `self.characters`、`axis` が有効軸のキー。違反は `StoryError`。
  4. `outcome = self.story.fire(beat.id, ctx, apply_effect=self._story_apply_effect, known_speakers=set(self.characters))`
  5. Episode を1件記録（kind=beat.kind、participants=beat.participants、witnesses=同じ、place=ctx.place、summary=`<kind>: <id>`、dialogue=`[{"speaker","text"}]` へ変換、effects=outcome.effects、flags=outcome.flags_set）
  6. `tick_count += 1` して Episode を返す（日常行動は行わない）
- `_story_apply_effect(from_id, to_id, axis, delta)`: 既存 `_apply_effect`（恋愛ゲート含む）を呼び、記録 dict を1件返す。
- `_story_context()` は spec の写像表どおり（place=プレイヤー現在地、time_label=slot_label、flags=story の flags、participants_here=プレイヤー同席集合、last_event_kind=直近 Episode の kind、tick=tick_count、feelings=dict(self.feelings) の写し）。
- `WorldSimulator.set_external_flag(flag)`: `story.set_external_flag` に委譲し、`_state_cache = None` でキャッシュを無効化する（story 状態はキャッシュキーに含まれないため）。
- `run(ticks)`: 各 tick の前に `finished` なら break し、それまでの Episode を返す。
- `_snapshot()` に `"story": self.story.state.to_dict() if self.story else None` を追加し、`_restore()` で `StoryState.from_dict` → `story.restore` する。snapshot は dict のコピーなので restore の検証失敗は起きない契約とする（起きた場合は元の例外を隠さないよう、復元例外は chain して伝播）。
- `state_dict()` に `"story": StoryState.to_dict() または None` を追加（`save_run` は state_dict 経由で自動的に含む）。
- `line_writer` は Beat の lines に適用しない。
- server（UI）は M2 では `story=None` のまま。StoryRunner を渡す場合の `/api/reset` は orchestrator 再生成により story も初期化される。UI への story 表示は非スコープ。

## architecture-rules の更新（design の出口条件）

- contract `domain-isolation`: layers に `world`・`story` を追加し、`domain → world` / `domain → story` を禁止。
- contract `pool-no-selection-or-generation`: `pool → story` を追加。
- contract `selection-no-pool`: `selection → story` を追加。
- 新 contract `story-isolation`: `story → world` / `story → selection` / `story → generation` / `story → infrastructure` / `story → cli` を禁止。
- `world → story` と `world → domain` は許可（禁止リストに入れない）。
- 各 contract の `layers` 配列にも `story`（該当時は `world`）を追加して整合させる。

## エラー処理

| 状況 | 例外 |
|---|---|
| JSON不正・型不正・上限超過・未知キー・重複ID・BOM・深ネスト・NaN/Infinity | `StoryError` |
| when DSL の不正 | `StoryError`（`CandidateError` を位置付きで包む） |
| 未知 Beat ID の fire | `KeyError` |
| fire の状態違反（終了後・once済み・cooldown・条件不成立・未知speaker・apply_effect欠落） | `StoryError` |
| world 統合の ID/軸違反 | `StoryError` |
| StoryState の復元不正 | `StoryError` |
| 宣言外の external flag | `StoryError` |

- エラーメッセージは `beats[i].<field>: <期待する制約>` 形式。入力値そのもの・絶対パス・秘密情報は含めない（型名は可）。

## テスト方針（AC → テスト名）

テストは `tests/test_story.py` に置く。AC-06 は `next_beat→fire` を1ステップとして表明する。

| AC | テスト名 |
|---|---|
| AC-06 | test_エンディング優先_多重endingはid昇順 |
| AC-07 | test_specialはfixedより優先_同種はpriority降順id昇順 |
| AC-08 | test_条件不成立は無変化 |
| AC-09 | test_効果はclampされLLM層をimportしない（`sys.modules` に `scenario_engine.generation` が無いことも表明） |
| AC-10 | test_決定性_独立ランナーと入力順逆転 |
| AC-11 | test_外部入力の境界と異常 |
| AC-12 | test_world統合_中断とEpisode |
| AC-13 | test_demoは固定出力（`scripts/story_demo.py` を subprocess で実行し最終行を完全一致） |
| AC-14 | test_終端後はno_opとrun早期終了 |
| AC-15 | test_oncefalseのcooldown |
| AC-16 | test_snapshotはStoryStateも巻き戻す |
| AC-17 | test_保存復元とフラグ競合 |
| AC-18 | test_fire契約 |
| 不変性 | test_状態とBeatは外部から不変 |
| フラグ | test_external_flagとキャッシュ無効化 |

## 審査指摘の反映（Round 2）

- AC-13 テストは subprocess の `returncode == 0` を表明する。デモは内部 assert（fixed/special/ending の順序・回数・ticks）を持ち、失敗時は exit 1。期待数は固定 pack・固定 seed から得た値をデモ内の定数とし、テストは最終行の完全一致で照合する。
- `StoryOutcome.effects` の各記録は必須6キー `{"from","to","axis","delta","before","after"}`。world アダプタは `_apply_effect` の記録をそのまま返してよく、`gated_romance` は world 固有の任意キーとして許容する（単体の `clamp_applier` は6キーのみ）。
- Episode へ渡す前に `participants` / `effects` / `flags` を `list(...)` に変換する（`Episode` は list 型）。
- `Beat.conditions` の不変性: frozen フィールドの再代入不可を保証し、ネスト値は「読み取り専用として扱い、`to_dict` は深いコピーを返す」方針。不変性テストは再代入と `to_dict` のコピー隔離を表明する。
- `restore` は `last_fired` を `MappingProxyType` に正規化してから差し替える。
- `StoryState.from_dict` は `finished=True ⇔ ending が used` の両方向を検証する。
- `BeatPack.beat_ids` は派生プロパティ（`to_dict` には含めない）。`BeatPack.to_dict` は beats を id 順、フラグをソート順で出力する。
- `set_external_flag` の非文字列は `StoryError`。world 利用時は `WorldSimulator.set_external_flag` を使う（runner 直接呼び出しでは `_state_cache` は無効化されない）。
- architecture の `allowed[]` に `scripts/story_demo.py`（story→world）と `tests/test_story.py`（story→world）を理由付きで追加する計画（tasks で実ファイル更新）。
- `last_fired` の tick 上限 10^9 は破損・過大値の検出用の実用上限。`fire` でも `ctx.tick` を同じ上限で検証する。
- `apply_effect` 欠落時の `StoryError` は AC-18 とは別の独立テストで表明する。
- AC テスト名の範囲を補う: AC-06 は ending vs special も、AC-15 は once=false ending の1回限りも表明する（パラメータ化可）。
- `clears_flags` と `relationship` のキャラID typo は U-020（ゲーム側 pack 検証）に含める（spec の U-020 記述は次回更新時に拡張する）。

## 審査指摘の反映（tasks Round 2）

- AC-13 の期待行を design で固定する: `DEMO OK: fixed=2 special=1 ending=1 ticks=8`。
  - デモのシナリオ: tick0=開始 fixed、tick1-2=日常（Beat なし）、tick3=special、tick4-5=日常、tick6=fixed（中間）、tick7=ending の計8 tick。
  - テスト 004 はこの固定行を表明し、実装の出力を写して期待値を作らない（定数ミラー禁止）。
- タスク状態（README の表・各チケット frontmatter）の更新はメイン進行役（オーケストレーター）が行う。実装ワーカーは自分の担当外の docs を更新しない。
- タスク 004 の補足表明: `fire` の `ctx.tick` 上限超過、`set_external_flag` の非文字列、手組み `StoryState` を `restore` した後の外部変更が内部へ波及しないこと、eval/exec/os.system の AST/grep 検査（対象は `src/scenario_engine/story`）、sentinel 文字列・絶対パスを使ったエラーメッセージ非漏洩。

## 追記（tasks Round 2 追加分）

- StoryState の不変条件は両方向とする: `finished=True ⇔ used` に `kind=ending` の Beat が1つ以上（§StoryState の一方向の記述をこの両方向で読み替える）。
- テストの配置: 総合テストは `tests/test_story.py`、実装チケットの smoke は `tests/test_story_smoke.py`。
- デモ `scripts/story_demo.py` は `--pack`（省略時は内蔵 pack）と `--seed` を受け、同 seed で同一出力になることを表明する。
- `gated_romance` は world アダプタの任意キーとして扱う（必須6キーは不変）。
- `StoryRunner.restore_dict(data)` を公開 API に追加（world の `_restore` 用）。`validate_condition_set` / `evaluate_condition_set` は `Mapping` を受ける。
- architecture の `allowed[]` は実装時点で story 関連4件（demo・総合テスト・smoke・テストの generation 非 import 表明）＋既存2件。
- `last_fired` の未来 tick はローカル保存を信頼する（改竄対策は U-020 の範囲）。






