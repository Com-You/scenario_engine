# Tasks: parameterization（パラメータ化・汎用化）

- 出所: 2026-12-21 ユーザー指示「複数の箇所もパラメータ的に変動して物語によって変更できるように。その他もパラメータにして汎用的にできる箇所がないか複数のサブエージェントでレビューして」。
- 4視点レビュー（pool/story・world・generation・game/export）の統合結果と、段階的な実施計画。
- 制約: 既存データ・既存セーブ・既存テストの意味を壊さない（既定値は現行挙動と同一にする）。依存追加なし。

## 統合した優先順位

### Wave 1（本増分・既定値は現行のまま。実装済み・検証中）
| ID | 内容 | 担当範囲 |
|---|---|---|
| PA1 | `Candidate` の participants 上限 2→4（story の 8 とは別）。位置トークン `a..d`（conditions / lines の話者）と `_resolve`。範囲外は `CandidateError` | `pool/` |
| PA2 | `CandidatePool.filter_explained(participants_mode="exact"|"subset"|"superset")`（既定 exact） | `pool/pool.py` |
| PA3 | `WorldSettings.rules`（検証付き・既定=現行値）: `encounter_prob`(0.35) / `max_events_per_character`(1) / `pool_candidate_limit`(10) / `template_cooldown`(4) / `memory_recent_n`(None=全件) | `world/sim.py` |
| PA4 | `WorldSettings.primary_axis`（任意・有効軸のみ）。`AxisDef.gate`（`None|"mutual_interest"`）。恋愛ゲートは `gate=="mutual_interest"` を正とし、未指定で key が `romance` のときは従来互換で mutual_interest とみなす | `world/` |
| PA5 | NPC 自律行動（別ループ `npc-autonomy` の契約 901〜903） | `sample_game/` |

### Wave 2（次増分・記録のみ）
- generation: participants 2→N（1〜6）、band の複数軸、pack の narrative profile（prompt/outcome/effect 語彙）と `prompt_version` 選択、生成次元の有効化・重み、資源上限の settings 化。
- world: `EncounterRules` の本格適用、軸ごとの効果配分（effect_weights）、記憶窓の要約、噂ポリシー、時間帯定義の拡張。
- pool: `effects_multi`（N人 effects）、pending の participants 化、location の any_of 化。
- game/export: export に `rules` と `manifest` を追加し engine が既定値へマージ。試合・章・決断・サポート ID のデータ化。power 係数の RULES 移設。
- game: ROUTE_FLAG / CARD / SUPPORT のデータ導出、初期値の content 化。

## 今は汎用化しないもの
- 知識分離（共有メモリは不採用）、数値適用主体（プログラム）、tick の原子性・巻き戻し。
- state v3 のキー集合・セーブラッパ検証・hash の決定性（保存形式の互換）。
- 入力の安全上限（キャラ・軸・場所・時間帯の上限、文字列長、サイズ）は防御境界として固定。
- 関係値のレンジ（0〜100）と既定 50。
- `llm_cli` の env 許可リスト・deny ツール（セキュリティ境界）。

## 検証
- `verify.ps1` / `review-architecture.ps1 -FailOn warning` / `node --test` / `pytest`。
- 既定値が現行と同じであることを golden・既存テストで表明する。
