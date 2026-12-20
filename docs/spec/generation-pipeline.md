# Spec: オフライン生成パイプライン

- ステータス: approved（ペルソナボード 4名承認 2026-12-19。審査方式: 分離可・サブエージェント審査）
- 日付: 2026-12-19
- 親仕様: `docs/spec/scenario-engine.md`
- ループ: `docs/loop/generation-pipeline.md`（L4）

## 目的・背景

候補プールを数百件規模へ増やすため、LLM で候補を大量生成し、検証と人の選別を経てプールへ入庫する。LLM はオフライン工程でのみ使う。自動入庫はしない（不変条件7）。

## スコープ（やること）

1. **列挙**: キャラペア・場所・時間帯・関係値軸と帯域・slot の直積の総数 `total` を計算し（materialize しない）、`k = min(max_requests, total)` 件を `random.Random(seed).sample(range(total), k)` で決定的に選ぶ。index は mixed-radix（次元順は cast_pairs → places → slots → axes → bands）で復号する（メモリ O(k)）。1リクエストの `band` は**1軸のみ**。リクエストIDは `req-<4桁連番>`。`max_requests` は 1〜1000（0 と 1001 は `GenerationError`）。CLI では `--seed` と `--max-requests` が必須（既定値なし）。`total=0` なら0件で正常終了。
2. **生成**: `Generator` Protocol（同期）: `generate(request, prompt, *, attempt: int) -> str`（生応答）。実装は `OpenCodeCLIGenerator`（`opencode run --format json`）と `TemplateGenerator`（LLM なし）。
3. **数値は LLM に決めさせない**: 生応答からは既知フィールド（lines / outcome / tags）だけを抽出し、effects は `PackEffectTable` からプログラムが合成する。生応答中の数値・未知キーは抽出段階で捨てる。
4. **検証**: 抽出後の `GenerationResult` は厳格検証（未知キー拒否・型・上限）。さらに未知キャラ/軸/場所、重複ID・正規化台詞ハッシュ重複、長さを決定的に検証する。意味チェック（禁止事項・矛盾）は CLI 生成器では既定 ON（`--no-semantic-check` で無効）、`TemplateGenerator` では OFF。有効時は同一 CLI の別プロンプトで行う（U-021）。意味チェックのプロンプトも生成と同じ境界（当該2人のみ・CastMember 切り詰め・24 KiB 上限・ツール無効）を適用し、応答は埋め込み JSON 抽出後にキー `{"ok"}` のみ・bool 値であることを厳格に検証する。
5. **人の選別**: 生成物は `ApprovalStore` に入り、人が approve して初めて候補ファイルへ入る。自動入庫はしない。
6. **受け渡し**: 承認済みは `data/generated/<run_id>/approved_candidates-<3桁>.json`（各 ≤1 MiB）へ書き、`load_approved_candidates(run_dir)` が連番順に連結して `Candidate` 列を返す（内部で既存 `load_candidates` を使う）。chunk の候補内容が approvals.json の approved 候補の `Candidate.to_dict()` と完全一致することを検証し、不一致は `GenerationError`。
7. **ログ**: プロンプト・応答・検証結果・却下理由を `log.jsonl` に保存し、秘密は redaction する。
8. **失敗許容**: リトライ上限つきで記録し、全体を止めない。

## 非スコープ

ゲーム側、実行時 LLM、モデル品質の評価（eval-driven は別増分）、ベクトル検索、`world/actors.py` との CLI 実行コードの共通化（フォローアップ）。

## 配置と層

- 実装は `src/scenario_engine/generation/`（`models.py` / `llm_cli.py` / `pipeline.py` / `approval.py` / `__init__.py`）。人の操作 CLI は `scripts/generation_cli.py`（driver）。
- 依存方向: `generation → domain`・`generation → pool` は可。`generation → world`・`generation → selection`・`generation → story` は禁止。`world`・`selection`・`story` → `generation` も禁止。`scripts/` はどれにも依存してよい。
- キャラ・軸・場所の設定は generation 所有の plain DTO で注入する。`world.models` を import しない。
- CLI 実行コードは `generation/llm_cli.py` に自己完結で実装する（`world/actors.py` を import しない。共通化はフォローアップ）。
- `docs/architecture-rules.json` に generation-isolation 契約を追加済み（generation ↔ world/selection/story の双方向を禁止）。

## データ型と上限

外部 JSON は境界で検証する。bool を int とみなさない。NaN / Infinity は拒否する。

| 型 | 制約 |
|---|---|
| GenerationPack | `{"cast": [...], "axes": [...], "places": [...], "slots": [...], "default_cooldown": int, "scene_hints": [...]}`。cast ≤50、axes ≤50、places ≤50、slots ≤24、`default_cooldown` は0〜10000（既定4）、scene_hints ≤50件×≤500文字。ファイル ≤1 MiB・UTF-8（BOM なし） |
| CastMember | `{"id", "name", "personality", "speech", "goal", "forbidden", "role"}`。全フィールド文字列必須・空/空白のみ不可（`forbidden` 含む）。id/name ≤100、他 ≤2000、`forbidden` はプロンプトでも切り詰めない |
| AxisInfo | `{"key", "label", "bands": [[min, max], ...]}`。bands は0〜100の昇順・非重複・≤50 |
| GenerationRequest | `{"id", "participants"（cast 内・一意・2件）, "place"（places 内）, "time_label"（slots 内）, "slot"（slots 内）, "band": {1軸: [min, max]}, "scene_hint"（≤500）}`。id ≤100 |
| GenerationResult | `{"lines": [{"speaker","text"}], "outcome", "tags"}`。lines 1〜50・text ≤2000・speaker は participants か `narrator`、outcome は3値、tags は非空一意 ≤20件×≤100（不変タプル。`to_dict()` は list を返す） |
| PackEffectTable | `{"positive": {axis: delta}, "neutral": {...}, "tense": {...}}`。3カテゴリ必須・axes 内・delta は bool 不可の int ±1000・カテゴリあたり ≤50軸・未知カテゴリ拒否。空の軸集合は可 |
| LLM 生応答 | 256 KiB 超は拒否 |

- `GenerationError(ValueError)`: 上記の検証失敗・列挙不正・承認操作の不正。`PromptTooLongError(GenerationError)` はプロンプト 24 KiB 超過を表す。
- `GeneratorError(RuntimeError)`: LLM CLI 境界の失敗。`GeneratorTimeoutError(GeneratorError)` は CLI タイムアウトを表す。`PromptTooLongError` / `GeneratorTimeoutError` は `scenario_engine.generation` から公開する。
- 保存先は `data/generated/<run_id>/`。`run_id` は既定 `YYYYmmdd-HHMMSS-<seed>`。`--run-id`（generate）と `--run <run_id>`（list/approve/reject/sync）は `[A-Za-z0-9._-]{1,64}` に一致する必要があり、`"."` と、`".."` を部分文字列として含む値（例 `a..b`）を拒否する。`GenerationSettings.run_id` も同じ規則で `"."` を拒否する。CWD の `data/generated` 配下へ解決して封じ込めを確認する。
- ファイル: `requests.json`・`candidates.json`（生成された有効候補）・`approvals.json`・`approved_candidates-<3桁>.json`・`log.jsonl`・`run.json`。`run.json` の厳密キーは `pack` / `effects`（effect table 本体）/ `seed` / `cli_flags` / `model` / `prompt_version`（既定 `"1"`）/ `semantic_check` の7つ。`cli_flags` は CLI 実行時の引数情報（`generator` / `no_semantic_check` / `max_requests` / `seed` / `model` / `run_id` を含む辞書）。

## プロンプトと生成境界

- プロンプトは「指示」と「データ」を明示マーカーで区切り、データ内の指示文を実行しないよう指示する。データには**当該ペアの2人分の設定と今回の条件だけ**を含める（全 cast は入れない）。プロンプト内では CastMember の personality / speech / goal を各1500文字へ切り詰め、`forbidden` は切り詰めない。意味チェック用プロンプトにも同じ切り詰めを適用する。
- CLI は引数配列で起動し shell を使わない。プロンプトは最終 argv 要素で 24 KiB 以下。プロンプトの UTF-8 24 KiB 超過は `PromptTooLongError(GenerationError)` を送出する。意味チェックプロンプトの超過は CLI を実行せず、pipeline が stage=`semantic`・`reject_reason="too_long"` として記録する fail-closed の不採用（リトライしない）。
- 作業ディレクトリは `run_dir/work/`（生成物を置かず、ツールを deny する `opencode.json` のみを置く制御ディレクトリ）。`opencode.json` は一意な一時ファイル＋`os.replace` で書き、既存の symlink / ハードリンクのリンク先を書き換えない。
- **ツール権限**: 生成 CLI はツール無効・読み取り専用の設定で起動する（具体的なフラグ/設定は design で確定）。
- 子プロセスの環境変数は許可リストのみ: `PATH` `SystemRoot` `SystemDrive` `ComSpec` `PATHEXT` `TEMP` `TMP` `HOME` `USERPROFILE` `APPDATA` `LOCALAPPDATA` `PROGRAMDATA` `LANG` `SCENARIO_OPENCODE_CLI` `OPENCODE_MODEL` `SCENARIO_MODEL`。照合と秘密系の除外は大小文字非依存で行い、出力キーは許可リスト表記へ正規化する。`*_KEY|*_TOKEN|*_SECRET|*_PASSWORD` は許可リストにあっても渡さない。`run_cli` の `env` を省略した場合も同じ許可リストだけを子へ渡す（親環境を全継承しない）。
- 子プロセスの stdout は 1 MiB（`1024 * 1024` バイト）を上限に有界捕捉し、超過時は子プロセスを終了して `GeneratorError` を送出する（出力内容は例外メッセージに含めない）。stderr は別スレッドでドレインしてパイプ詰まりを防ぐ。ドレインの `join` がタイムアウトした場合（孫プロセスがパイプを保持する等）は部分出力を返さず `GeneratorError` にする。明示 `env` を渡した場合は許可リストを通さずそのまま使うため、製品コードは `build_child_env(os.environ)` を使う。
- `extract_text_events` は `llm_cli` の公開関数で、`--format json` の `type=="text"` イベントの `part.text`（または `event.text`）を連結し、イベントが無ければ stdout をそのまま返す。応答はテキストとしてのみ扱い JSON を抽出する。eval / exec / シェル実行はしない。
- 意味チェック応答の埋め込み JSON 抽出はコードフェンス・波括弧候補から行い、キー集合が `{"ok"}` のみで値が bool であることを厳格に検証する。

## 検証と却下理由

- 却下理由の有限語彙: `schema` / `unknown_character` / `unknown_axis` / `unknown_place` / `duplicate_id` / `duplicate_lines` / `too_long` / `llm_invalid_json` / `timeout` / `forbidden`（意味チェック有効時のみ）。
- 正規化台詞ハッシュ: 各行の text を strip して空行を捨て、話者 `a` / `b` を participants の正準順 ID へ置換（`narrator` と実 ID はそのまま）。各行の speaker と text をそれぞれ NFKC 正規化＋空白圧縮し `speaker: text` 形式で行順を保って `\n` 結合した SHA-256。
- 検証で落ちた生成物は承認ストアに入れず、ログに理由を残す。
- 長さ上限超過（lines 50行超・speaker / text / tag の長さ超過・候補ID 100文字超など）は `too_long` としリトライしない。意味チェックプロンプトの UTF-8 24 KiB 超過（`PromptTooLongError`）も stage=`semantic` の `too_long` とし、リトライしない fail-closed 不採用とする。`GenerationResult` の長さ以外の厳格検証失敗（未知キー・型・outcome・tags 不正など）は `schema` としリトライ対象にする。
- `unknown_axis` / `unknown_place` は列挙由来（pack 妥当なリクエスト）の通常経路では到達しない防御分岐である（将来のリクエスト外部注入等に備えた検証）。`duplicate_id` は主に承認先 `add_pending` が `GenerationError` を送出した場合に記録し、pipeline はそのリクエストを rejected として記録して継続する（stage=`generate`）。

## 承認と入庫

- `ApprovalStore(run_dir, request_ids, pack, max_items=1000)`（pack は participants / 軸検証に使う）は独自スキーマ `{"next_id", "items": [{"id","request_id","candidate","status","reason"}]}`。item id は1始まりの整数。status は `pending` / `approved` / `rejected`。reason は `pending` / `approved` では空文字のみ、`rejected` では `human_reject` / `schema` / `duplicate_lines` / `forbidden`。
- `approve(id)` / `reject(id, reason)` は pending からのみ。同じ操作の再実行（同じ理由での再却下を含む）は no-op（冪等）、逆操作・異なる理由での再却下は `GenerationError`。
- 永続化は変更のたびに approvals.json を一意な一時ファイル（`mkstemp`）→`os.replace` で保存し、その後に承認済み chunk を approvals.json から再生成する順（approve では approved 全体を再生成）。いずれの書込も既存の symlink / ハードリンクのリンク先を書き換えない。chunk 書込失敗時は `GenerationError` とし、approvals.json が正本のまま（次回操作または `sync` で再生成）。
- 人の操作 CLI（`scripts/generation_cli.py`、driver）:
  - `generate --pack <path> --effects <path> --seed <int> --max-requests <int> [--model <m>] [--run-id <id>] [--no-semantic-check] [--generator {opencode,template}]`。`--seed` と `--max-requests` は必須。`--generator template` は `TemplateGenerator` を使い意味チェック常に OFF、`opencode`（既定）は意味チェック既定 ON で `--no-semantic-check` で OFF。`--model` 未指定時は環境変数 `OPENCODE_MODEL` を使い、実行ファイルは `SCENARIO_OPENCODE_CLI` を優先する（未設定時は `opencode`）。
  - `list --run <run_id>` / `approve --run <run_id> <item_id>` / `reject --run <run_id> <item_id> --reason <code>` / `sync --run <run_id>`（承認済み chunk の再生成）。
- `load_approved_candidates` は chunk の連番・欠番・ID 集合・件数に加えて、approvals.json の approved 候補と chunk の候補の**候補内容（`Candidate.to_dict()`）の完全一致**を検証する（不一致は `GenerationError`）。approved item 間の `candidate.id` 重複も `GenerationError`。
- approval 境界で `CandidateError` を包む `GenerationError` は、例外メッセージに `CandidateError` の詳細（入力生値を含み得る）を連結せず固定文言にする（`from exc` の例外チェーンは保持する）。
- 生成 pipeline が `approval_sink.add_pending` の `GenerationError` を受け取った場合、そのリクエストを rejected として記録し `reject_reason="duplicate_id"`（stage=`generate`）でログして継続する。
- `from_state` は未知キー拒否・request_id が requests.json の ID 集合に含まれること・id（1始まり整数）と request_id の一意・status 3値・reason 整合（pending/approved は空文字、rejected は語彙）・candidate 検証・next_id（最大 id+1 以上）・items ≤1000 を一括検証する（失敗時は以前の状態を保つ）。approvals.json は 5 MiB 上限。

## ログ

- `log.jsonl` は1行1 JSON（`json.dumps` で改行をエスケープしログ注入を防ぐ）。
- 記録: `request_id` / `attempt` / `stage`（`generate` / `semantic`）/ `prompt_sha256` / `prompt` / `response` / `outcome` / `reject_reason` / `model` / `elapsed_ms`。
- redaction は大小文字非依存で全文字列フィールドに適用し、`*_KEY|*_TOKEN|*_SECRET|*_PASSWORD` 環境変数の値をマスクする。
- 10 MiB で `.1` → `.2` の連番ローテーション（保持は3ファイルまで）。

## リトライ・タイムアウト

- 1リクエストあたり最大3試行（attempt は1始まり）。各呼び出しのタイムアウトは120秒。
- リトライ対象（LLM 出力の品質に依存する失敗）: `GeneratorTimeoutError`（`reject_reason="timeout"`）/ その他の `GeneratorError`（非0終了等、`llm_invalid_json`）/ 生応答の抽出失敗（`llm_invalid_json`）/ GenerationResult の厳格検証失敗（`schema`）。timeout 分類は例外種別（`GeneratorTimeoutError`）で行い、メッセージ文字列では判定しない。
- リトライしない（決定的検証の失敗）: `unknown_*` / `duplicate_*` / `too_long` / `forbidden`。理由を記録して次へ進む。
- 意味チェック（有効時、生成成功後に最大1回）の失敗はリトライせず、そのリクエストを不採用として記録する: `PromptTooLongError`（プロンプト 24 KiB 超過）は `stage="semantic"`・`reject_reason="too_long"`、判定 false は `forbidden`、その他の例外・タイムアウト・不正戻り値は `llm_invalid_json`（`stage="semantic"`）。
- 総 LLM 呼び出し上限は `max_requests × 4`（生成3回＋意味チェック最大1回/リクエスト）。

## 決定性

- 列挙・index 復号・ID・正規化ハッシュ・PackEffectTable 合成は決定的（Python 3.13 固定。mixed-radix の次元順を固定）。
- LLM 生成は非決定的。決定性の表明は `TemplateGenerator` と fake E2E に限定する（AC-35）。run_id は決定性の対象外で、AC-35 は最終行のみ完全一致とする。
- `TemplateGenerator` の台詞は participants の実 ID を話者とし `request.id` 等を含む決定的テキスト（同一 run の別リクエストで `duplicate_lines` にならない）。

## 受け入れ基準

| ID | シナリオ | Given | When | Then | 具体値／期待値 |
|---|---|---|---|---|---|
| AC-29 | 列挙の決定性 | 同seed・同pack | 2回列挙 | 完全一致 | GenerationRequest 全フィールド列が一致。異seedでは列が変わる（`k == total` のときのみ集合が同じ）。materialize しない |
| AC-30 | LLM数値の非依存 | 生応答に `effects`・`delta`・未知キーを含む | 生成 | 数値を捨て PackEffectTable のみ反映 | 候補 effects が表と完全一致。抽出段階で未知キー破棄、GenerationResult 検証は別段階 |
| AC-31 | 決定的検証と意味チェック | 未知キャラ/軸/場所・重複ID・重複台詞・長さ超過。意味チェック ON/OFF | 生成 | 承認ストアに入らない | `reject_reason` が有限語彙の該当値。ON は forbidden が記録され、OFF は意味チェック呼び出しが無い（fake CLI の呼び出し回数で表明）。run.json に ON/OFF が記録される |
| AC-32 | 承認と入庫 | 未承認・承認・却下。不正な approvals.json | 選別 | 未承認は入らない | approve で `approved_candidates-000.json` が増え `load_approved_candidates` で読める。却下は入らない。冪等。改竄は `GenerationError` |
| AC-33 | ログ | fake generator が sentinel を応答に含め、sentinel を `*_SECRET` 環境変数にも設定 | 実行 | ログ記録 | 必須キーあり。sentinel を含まない。改行入り応答が1行 JSON として読める |
| AC-34 | 失敗許容 | 1回目タイムアウト・2回目不正JSON・3回目成功。3回とも失敗する別リクエスト。決定的検証失敗 | 生成 | リトライ後に継続 | 成功は採用。全失敗は記録して次へ。決定的検証はリトライしない（呼び出し回数で表明） |
| AC-35 | fake E2E | TemplateGenerator・固定pack | 実行 | exit 0 | 最終行 `GEN OK: requests=<n> accepted=<n> rejected=<n> pending=<n>` に完全一致。同seed同一最終行。不正packは exit 1 |
| AC-36 | 外部入力上限 | pack 1 MiB ちょうど/＋1、cast 50/51、effect table の3カテゴリ欠測、delta ±1000/±1001、bool、NaN、未知キー、BOM、run_id/`--run` の `.`・`..`・`a..b`、GenerationResult の lines 50/51・text 2000/2001・tags 20/21・outcome 不正・speaker 不正 | 読込 | 上限ちょうどは可、超過・不正は拒否 | `GenerationError` |
| AC-37 | 生成境界 | fake CLI が argv/env/cwd を記録。不正 envelope を返す場合 | 生成 | 検証 | cwd は `run_dir/work`。引数は配列で shell 結合なし。ツール無効化の指定あり（design の確定値）。データ区切りあり。env に秘密系が無い。不正 envelope は `llm_invalid_json` |
| AC-38 | Candidate 写像 | band 1軸・place・slot を持つ request | 承認 | 生成候補 | participants は正準順・location=place・time_window=[slot]・conditions=relationship(a→b, axis, min/max)・tags は slot を予約（`sorted(set(tags)-{slot})[:19]+[slot]`）・id=`{run_id}:{request.id}` で100文字以内（超過は承認時に `GenerationError`）・cooldown=pack 既定・status=active・weight=1・max_uses=None・sets_flags=[] |
| AC-39 | 層 | 実装 | `review-architecture.ps1 -FailOn warning` | exit 0 | generation から world/selection/story への import なし（AST 検査を含む） |

## 未決事項

- U-021: 生成用と検証用モデルを分けるか（U-001 の再評価条件）。blocks: 品質評価時。
- U-022: 生成件数の目標とコスト上限（U-014 と関連）。blocks: 実運用の生成量。


