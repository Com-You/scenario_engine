# Spec: 候補プールの WorldSimulator 統合

- ステータス: approved（spec ゲート 4ペルソナ承認 2026-12-19）
- 日付: 2026-12-19
- 親仕様: `docs/spec/scenario-engine.md`（draft・例外記録あり）
- ループ: `docs/loop/pool-integration.md`（L4）
- 関連: `docs/tasks/m1-core/contract.md`、`docs/design/story-layer.md`

## 目的・背景

M1-core でゲーム非依存の候補プール・条件評価・選択ポリシーが完成し、M2 でストーリービート層が `WorldSimulator` に統合された。しかし日常会話は依然として `WorldSimulator` 内のテンプレート選択が担っており、候補プールが使われていない。本増分は、日常会話のソースを候補プールへ接続し、「事前生成した候補から選ぶ・数値はプログラムだけが決める・実行時に LLM を呼ばない」という基盤の原則をシミュレータ上で成立させる。

## スコープ（やること）

1. `WorldSimulator(..., pool: CandidatePool | None = None, policy: SelectionPolicy | None = None)`。組合せは次の決定表:
   - 両方 None: 従来のテンプレート挙動を完全維持（非破壊）。
   - pool=None・policy 指定: policy は無視する（`select` を呼ばない）。
   - pool 指定・policy=None: 既定の `WeightedRandomPolicy`（sim 所有の専用 RNG を注入）。
   - 両方指定: その policy を使う。カスタム policy の内部状態は呼び出し側責任（既定ポリシーの RNG だけ sim が snapshot する）。
2. ペア会話 tick でペア用 `ConditionContext` を構築し、`filter_explained(ctx, limit=10)` → `policy.select`（limit は 10 固定）。
3. 選ばれた候補で Episode を記録し、effects を world のゲート付き適用で反映し、`sets_flags` をペアフラグへ入れ、`mark_used` する。
4. 解決優先順位（決定表。Beat は 1 tick 1件、候補プールは 1ペア会話につき最大1候補）:

   | 状況 | 動作 | pending |
   |---|---|---|
   | Beat 条件成立 | Beat のみ（pool・template を回さない） | なし |
   | pool 有効・ペア一致候補 > 0・policy が ID | 候補で会話 | なし |
   | pool 有効・候補 > 0・policy が None | template（無ければ相互作用なし） | `policy_none` |
   | pool 有効・候補 0 | template | `no_candidates` |
   | pool 無効 | template | なし |
   | policy が候補外 ID | `ValueError`（設定/実装バグ） | なし |

5. pending: ペア（正準順）と理由の組で重複排除する（重複判定は pending 中の項目のみ。解決済みは履歴として保持してよい）。キーに可変値（cooldown 残り等）を含めない。items 全体の上限 1000 件で、超過時は最古の解決済みを退避し、無ければ捨てて `dropped` を加算する。理由語彙は `no_candidates` / `policy_none` の有限集合。自動生成・LLM 呼び出しはしない。
6. Beat 判定を先に行い、Beat 発火 tick は pool を回さない（共通シーンが日常会話に負けない）。
7. `CandidatePool` と `PendingQueue` の実行状態を snapshot / restore / state_dict / save_run に含める。既定ポリシーの RNG も snapshot に含める。
8. 層宣言: `world → pool/selection` を利用可とし、`pool → world` / `selection → world` を禁止する。world と pool/selection を併用する統合テスト・デモは `allowed[]`（from/to/file/reason）に登録する。

## 非スコープ

- LLM セレクタ（U-001）、オフライン生成、永続化形式（U-003）、記憶要約（U-004）、ゲーム（TS）側、ペアフラグと story フラグの統合（U-016）。

## 不変条件

- ペア用 `ConditionContext`: `place` はペアの居場所、`participants_here` は同場所のキャラ集合、`flags` は**ペア単位フラグ＋story のグローバルフラグ（読み取り専用で合流。D-M5）**、`feelings` は world の関係値の写し、`time_label` は時間帯、`last_event_kind` は直近 Episode の kind、`tick` は tick_count。
- ペアは ID 昇順の正準順。
- ペア一致: 候補の participants 集合がペア集合と**等しい**ものだけ対象（1人候補・別ペア候補は対象外）。
- `a`/`b` は候補の participants の並びで解決する（効果の方向は作者が決める）。Episode の participants / witnesses はペアの正準順。
- 候補の定義は不変で、復元するのは実行状態（used_count / last_used / pending）だけ。

## 状態の保存と復元（外部入力として検証）

`state_dict` / `save_run` に次の形で含める（`null` は未使用）:

```json
"pool": {"candidates": {"<id>": {"used_count": 0, "last_used": null}}},
"pending": {
  "next_id": 1,
  "items": [{"id": 1, "context": {"pair": ["a", "b"], "reason": "no_candidates", "tick": 3}, "reason": "no_candidates", "status": "pending"}],
  "dropped": 0
}
```

- `CandidatePool.from_state(data)`: dict・未知キー拒否・ID 集合がプールと完全一致・`used_count` は0以上の int（bool不可）・`last_used` は null または0以上の int。違反は `CandidateError`。
- `PendingQueue.from_state(data)`: dict・未知キー拒否・items は最大1000件（`max_items` 指定時はその数以下）・id 一意・status は3値・reason は有限語彙・context は `{"pair": [str, str], "reason": str, "tick": int}`（pair は正準順で異なる2ID、context.reason は item.reason と一致、tick は0〜10^9）・pending 内の `(pair, reason)` 一意・`next_id` は最大 id+1 以上・`dropped` は0以上の int。違反は `ValueError`。
- 復元後も cooldown・used・pending の重複排除は継続する。
- `/api/reset` は sim 再生成のため、pool は呼び出し側が新しいインスタンスを渡す（本増分の server は pool=None のままで影響なし）。

## effects と Episode の写像

- 発火前検証: 候補 participants ⊆ world の characters、effects / effects_reverse の from/to ∈ characters、axis ∈ 有効軸。違反は `CandidateError`。
- effects は `participants[0] → [1]`、effects_reverse は `[1] → [0]`。world の `_apply_effect`（恋愛ゲート・clamp）経由で適用。
- `Episode.effects` は必須6キー＋`gated_romance`（world の記録形）。`sets_flags` はペアフラグ集合へ追加し、`Episode.flags` に記録。
- dialogue: speaker の `a` → `participants[0]`、`b` → `[1]`、`narrator` はそのまま、それ以外はそのまま（候補検証で participants 内）。
- `kind` は `interaction`。summary は `f"{place}で{name_a}と{name_b}が話した（候補 {id}）"`。
- `line_writer` は候補の lines に適用しない（固定候補文面）。

## 安全の不変条件

- 文字列はデータとしてのみ扱い、eval / exec / シェルへ渡さない。
- 秘密情報を候補データ・キャラ設定・ログに書かない（Episode / save_run に lines が入る）。
- world はファイルを読まない。候補は呼び出し側が `load_candidates` 等で検証済みの `Candidate` を `CandidatePool` へ渡す。パス封じ込めは呼び出し側の責務。

## 受け入れ基準

| ID | シナリオ | Given | When | Then | 具体値／期待値 |
|---|---|---|---|---|---|
| AC-19 | 非破壊（golden） | pool=None・seed固定・6tick | 変更前の golden と比較 | 完全一致 | 全 Episode フィールド＋feelings＋locations＋tick のシリアライズ一致。さらに2tick延長して一致（RNG検知）。pool/pending は None。counting policy を渡しても select 0回 |
| AC-20 | ペア一致と絞り込み | ペア(A,B)向け・別ペア(C,D)向け・条件不一致・cooldown中・used済み・有効 | 会話tick | 有効なペア候補のみ選択 | 選ばれたIDが期待集合と完全一致。mark_used 後は次tickで除外 |
| AC-21 | effects と Episode 写像 | effects / effects_reverse / sets_flags / speaker a・b・narrator / 90+20 / 10-20 / 恋愛ゲート対象 | 発火 | 期待どおり | after=100・0、gated_romance 記録、Episode.flags、dialogue 実ID、participants/witnesses 正準順、kind/summary。ID/軸違反は CandidateError |
| AC-22 | pending | 候補0件が連続。上限1000（N-1 / N / N+1） | tick | 重複なし・上限・dropped 加算 | キー=(ペア,理由)、policy_none も記録、自動生成なし |
| AC-23 | Beat 優先 | Beat と候補が同時成立 | step | Beat のみ | policy 呼出0・pool 状態不変・選択 RNG 状態不変・Episode kind=Beat |
| AC-24 | rollback | effects 適用中に例外（monkeypatch） | step | 巻き戻り | feelings/pool/pending/RNG/Episode/tick が発火前と一致 |
| AC-25 | 保存復元 | 進行→state_dict→from_state→続行。改竄 JSON（未知ID・負数・bool・未知キー・重複 pending・next_id 矛盾） | 保存/復元 | 正常は継続、改竄は拒否 | 復元後も cooldown・重複排除が継続。CandidateError / ValueError |
| AC-26 | 決定性 | 同一seed2回、seed 1..3 | 実行 | 一致・差分 | 同一seedで完全一致。選択ID列の集合が2種類以上。専用RNGが snapshot 対象 |
| AC-27 | 層 | 実装済み | `review-architecture.ps1 -FailOn warning` | exit 0 | Tier1 0 |
| AC-28 | pool/policy 組合せ | (None,None)/(None,policy)/(pool,None)/(pool,policy) | 実行 | 決定表どおり | 前者2つは select 非呼び出し（後者は無視）、pool のみは既定ポリシーで動く |

## 未決事項

- U-003 / U-004 / U-016 / U-017 は本増分で確定しない（必要になった時点で別増分）。

## 審査指摘の反映（Round 2）

- **適用単位**: 候補プールは「1ペア会話につき最大1候補」に適用する（talk 由来・practice 由来の両方）。決定表の「1 tick 1件」は Beat 判定にのみ適用し、同一 tick で複数ペアが会話する場合も既存の決定的なペア順で各ペア独立に処理する（pending キーもペア単位）。
- 決定表の「policy が None」は「`policy.select` の戻り値が None」を指す。
- **pending 上限**: items 全体で 1000 件（実行時・`from_state` とも同一）。AC-22 の N-1/N/N+1 は `PendingQueue` 単体に合成状態を入れて表明する（tick 経由では到達しない）。重複排除キーは pending 中の項目のみを対象とし、解決済み（approved/rejected）は履歴として items に残してよい。
- `PendingQueue.from_state` の item: 既知キー `{"id","context","reason","status"}` のみ。`id` は1以上の int、`reason` は有限語彙、`status` は3値、`context` は `{"pair": [str, str], "reason": str, "tick": int}`（未知キー拒否・深さ1・各文字列200文字以内・tick は0〜10^9）。pending 内で `(pair, reason)` は一意。
- `CandidatePool.from_state` は instance method。`last_used is not None ⇒ used_count > 0`（逆は許容: 外部 JSON 由来の used_count>0 / last_used=None は正当）。`last_used` は bool 不可の0以上の int。
- AC-20 の mark_used 後の除外は `max_uses=1` または `cooldown>=1` の候補で表明する。
- AC-24 の rollback 対象に world のペアフラグ集合を含める。
- summary の名前はペアの正準順（ID昇順）を使う。
- 専用 RNG は world seed から導出し（式は design で確定）、save_run には含めない（復元は snapshot 用）。
- 永続 fixed Beat（once=false・cooldown=0）が pool を飢餓させ得るのは作者責任（design に明記）。
- 親 spec の例外記録を M1-core 限定から「各増分のループ承認による先行実装」へ広げる。

