# Design: 候補プールの WorldSimulator 統合

- ステータス: approved（設計ゲート 4ペルソナ承認 2026-12-19）
- 対応 spec: `docs/spec/pool-integration.md`（approved）
- ループ: `docs/loop/pool-integration.md`（L4）
- 関連: `docs/tasks/m1-core/contract.md`、`docs/design/story-layer.md`

## 目的

日常会話を候補プール・条件評価・選択ポリシーへ非破壊で接続し、ストーリービート層と共存させる。LLM は使わない。

## モジュール構成と依存

- `pool/pool.py`: `filter_explained(..., participants=None)` と `to_state` / `from_state` を追加。
- `pool/pending.py`: `max_items` / `dropped` と `to_state` / `from_state` を追加。
- `world/sim.py`: `pool` / `policy` の注入、ペア文脈、選択、Episode 写像、pending、snapshot/state_dict。
- `selection/policy.py`: 変更なし（既定 `WeightedRandomPolicy` を world が構築）。

依存方向: `world → pool/selection` を利用可。`pool → world` / `selection → world` は禁止（`docs/architecture-rules.json` に追加）。

`allowed[]`（層外ファイルの誤検出抑止。from/to/file/reason）:
- `{"id": "integration-test-uses-world", "from": "pool", "to": "world", "file": "tests/test_pool_integration.py", "reason": "層外の統合テスト。world を構築して pool 統合を検証する"}`

## CandidatePool の公開 API 追加（M1-core 契約へ追記）

```python
def filter_explained(
    self,
    ctx: ConditionContext,
    *,
    limit: int = 10,
    participants: AbstractSet[str] | None = None,
) -> FilterResult: ...


def to_state(self) -> dict: ...
def from_state(self, data: object) -> None: ...  # instance method・全検証後に適用
```

- `participants`: 指定時は候補の participants 集合がそれと等しいものだけを評価対象にする（ペア会話で別ペア候補が limit を埋めるのを防ぐ）。`None` は従来どおり全候補。型は `AbstractSet[str]`（空集合・非文字列要素・非集合は `CandidateError`）。対象外の候補は評価前に除外し、`rejected` には含めない。
- `to_state`: `{"candidates": {id: {"used_count": int, "last_used": int | None}}}`（ID昇順）。
- `from_state`: 検証は dict・未知キー拒否・ID集合の完全一致・`used_count` は0以上の int（bool 不可）・`last_used` は None または0以上の int（bool 不可）。`last_used is not None ⇒ used_count > 0` を課す（`used_count == 0` で cooldown が効く状態を拒否）。`used_count > 0` で `last_used is None` は許容（外部 JSON 由来）。全検証後に一括適用し、失敗時は既存状態不変。違反は `CandidateError`（メッセージはフィールドパスのみで値を含めない）。

## PendingQueue の公開 API 追加

```python
class PendingQueue:
    def __init__(self, max_items: int | None = None) -> None: ...  # None=無制限（M1 互換）
    def enqueue(self, context: dict, reason: str) -> dict | None: ...
    @property
    def dropped(self) -> int: ...
    def to_state(self) -> dict: ...
    def from_state(self, data: object) -> None: ...
```

- `max_items` は 1〜10000 の int（bool 不可。違反は `ValueError`）。`reason_vocabulary` は任意の `Collection[str]` で、指定時は `enqueue` と `from_state` の両方で reason の所属を検証する（world は `{"no_candidates", "policy_none"}` を渡す）。
- `enqueue`: `len(items) >= max_items` のとき、解決済み（approved/rejected）の最古を1件退避する。それでも満杯なら `dropped += 1` して `None` を返す。`max_items=None` は常に entry を返す（従来互換）。重複排除は行わない（world の責務）。
- 戻り値は `dict | None` に広がるため、既存呼び出し（`scripts/pool_demo.py`、`tests/test_pool.py`、`tests/test_selection.py`）は None を明示的に扱うよう更新する（`max_items=None` では None にならない）。
- `to_state`: `{"next_id": int, "items": [entry...], "dropped": int}`（items は id 昇順）。
- `from_state`: 検証は dict・未知キー拒否・item の既知キー `{"id","context","reason","status"}` のみ・id は1以上 int で一意・status は3値・reason は `reason_vocabulary` 指定時の所属・context は `{"pair": [str, str], "reason": str, "tick": int}`（pair は正準順で異なる2ID、各文字列200文字以内、context.reason は item.reason と一致、tick は0〜10^9、未知キー拒否）・pending 内の `(pair, reason)` 一意・`next_id` は最大 id+1 以上（上限10^9）・`dropped` は0〜10^9 の int・items は `min(max_items or 10000, 10000)` 以下。全検証後に一括適用。違反は `ValueError`。

## world の統合

- `WorldSimulator(..., pool: CandidatePool | None = None, policy: SelectionPolicy | None = None)`。
- 組合せ: 両方 None=従来 / pool=None・policy 指定=policy 無視 / pool 指定・policy=None=既定 `WeightedRandomPolicy(専用RNG, null_weight=0)` / 両方指定=その policy。
- 専用 RNG: `random.Random(char_seed(settings.seed, "__pool_select__"))`。`_collect_rngs` と snapshot に含める。カスタム policy の内部状態は呼び出し側責任。
- ペア会話ごと（talk 由来・practice 由来の両方。1ペア最大1候補）:
  1. ペア用 `ConditionContext` を構築。
  2. `pool.filter_explained(ctx, limit=10, participants={A, B})`。
  3. selected が非空なら `policy.select(selected, _selection_context(ctx))`。`_selection_context` は `SelectionPolicy` 契約に合わせた plain dict（`{"place","time_label","tick","participants_here": sorted, "flags": sorted}`）。戻り値は None か selected 内の ID（それ以外は `ValueError`）。
  4. ID なら候補を発火。None なら template＋pending(`policy_none`)。selected 空なら template＋pending(`no_candidates`)。
- pending の重複排除キーは `(ペア正準順, 理由)` で、pending 中の項目のみを対象にする。`PendingQueue(max_items=1000)` を使い、`enqueue` が None を返した場合は既に `dropped` 加算済み。
- Beat 判定が先。Beat 発火 tick は pool を回さない（既存の早期 return を維持）。永続 fixed Beat が pool を飢餓させ得るのは作者責任。

## Episode 写像と effects

- 発火前検証: 候補 participants 集合＝ペア集合、各 ID が characters、effects/effects_reverse の axis が有効軸。違反は `CandidateError`（メッセージはフィールドパスのみ）。
- 適用順は M1-core と同じ「effects の軸キー昇順 → effects_reverse の軸キー昇順」。`effects` は candidate.participants[0]→[1]、`effects_reverse` はその逆。world の `_apply_effect`（ゲート・clamp）を使用。
- `sets_flags` はペアフラグへ追加し、`Episode.flags` に記録。
- Episode: kind=`interaction`、participants=witnesses=ペア正準順、place=ペアの居場所、summary=`f"{place}で{name_a}と{name_b}が話した（候補 {id}）"`（名前は正準順）、dialogue は speaker の `a`/`b` を candidate.participants 順に解決（`narrator`・実IDはそのまま）、effects は world の記録形（必須6キー＋`gated_romance`）。
- `line_writer` は候補の lines に適用しない。

## snapshot / state_dict / restore

- `_snapshot` に `"pool": pool.to_state() or None`、`"pending": pending.to_state() or None` を追加。
- `_restore`: pool/pending の現状をバックアップし、`from_state` で復元する。pending の pair が characters に存在することを検証する。途中で失敗したらバックアップへ戻して例外を伝播する（部分復元を残さない）。
- `state_dict` と `save_run` に `"pool"` / `"pending"`（`dropped` を含む）を含める。選択 RNG は save_run に含めない（snapshot のみ。復元はビット一致しないことを既知事項とする）。
- `/api/reset` は server が pool=None のままなので影響なし。pool を渡す場合、呼び出し側が新しいインスタンスを渡す。

## エラー方針と安全

- `from_state` のエラーメッセージはフィールドパスと制約のみ。入力値・絶対パス・秘密情報を含めない。
- 文字列はデータとしてのみ扱い、eval / exec / シェルへ渡さない。world はファイルを読まない（候補は呼び出し側が検証済みの `Candidate` を渡す）。
- 秘密情報を候補データ・キャラ設定・ログに書かない（Episode / save_run に lines が入る）。

## テスト方針（AC → テスト名。`tests/test_pool_integration.py`）

| AC | テスト名 |
|---|---|
| AC-19 | test_pool無効時はgoldenと一致する / test_pool無効時はpolicyを呼ばない |
| AC-20 | test_ペア一致とcooldownとusedで絞り込まれる（ペア逆順も一致） |
| AC-21 | test_候補effectsはworldゲート経由でEpisodeに写像される |
| AC-22 | test_pendingは重複せず上限1000でdroppedされる（queue 単体で合成状態） / test_worldはpendingを正しい理由と正準ペアで記録する |
| AC-23 | test_Beat発火tickはpoolを回さない（policy 0回・状態不変・RNG不変） |
| AC-24 | test_例外時はpoolとpendingとRNGとペアフラグが巻き戻る |
| AC-25 | test_保存復元と改竄拒否（context上限・items上限・status不正・語彙外reason・pair未知を含む） / test_復元後もcooldownと重複排除が継続する |
| AC-26 | test_決定性_同一seed一致と複数seedで選択列が変わる |
| AC-27 | architecture 実行で exit 0（証拠は review-architecture.ps1 -FailOn warning の出力） |
| AC-28 | test_poolとpolicyの組合せ決定表 / test_policyの候補外IDはValueError |

- golden: `tests/fixtures/golden_pool_none.json` を統合前コード（seed 固定・6tick）で生成して固定し、差分時に更新しない。生成コマンドと日時はタスクに記録する。
- 境界は上限連動（pending 999/1000/1001 は queue 単体、1 MiB 等の既存境界は M1-core テストが担う）。

## リスクと前提

- `filter_explained` の `participants` 制限は M1-core の API 追加。既存テストへの回帰がないことを verify で確認する。
- golden は統合前コードに依存する。Task 順序（golden 取得 → 統合）で保証する。
- `PendingQueue.enqueue` の戻り値が `dict | None` に広がる（`max_items=None` では常に dict で後方互換）。
- 保存復元は選択 RNG を含まないためビット一致しない。cooldown・pending の重複排除の継続で表明する。


