---
name: swarm
description: 複数領域のタスクを管理者エージェント経由で並列実行する。OpenCode専用。大きな改修・複数ファイルの同時進行のみに使い、単一ファイルの小修正では使わない。Use when running multi-area tasks in parallel via a manager and workers.
metadata:
  triggers:
    - swarm
    - 並列開発
    - 並列作業
    - 手分けして進める
    - 手分けして
    - 複数領域を並列
---

# swarm: 並列開発(管理者→ワーカー)

2つの実行モードに加え、worktree-per-manager運用がある。単一ツリー(同一作業ツリー内で分担・統合)と払い出し型(作業ごとにworktreeを払い出す)とworktree-per-manager(manager毎にworktreeを払い出し反復消化)。規模判定で使い分ける。

## 目的

1つの大きな作業を複数領域に分け、管理者サブエージェントがワーカー群へ振って並列に進める。単独エージェントの直列作業より待ち時間を減らす。

## 起動条件(自動発火あり)

- **使う**: 複数ファイル・複数領域にまたがる作業で、分割して並列化できる場合(例: 「APIと画面とテストを手分けして」「3領域を並列で進めて」)。
- **使わない**: 単一ファイルの小修正・単発バグ1件・相談・雑談。該当時は通常の実装手順(タスク分解→implement)を使う。
- **規模判定**: 共有部≥30% または 共有file≥3 または チケット≤2 に該当したら並列化せず、main が軽量直行手順((1)implement (2)軽量検査 (3)承認・マージ)で片付ける。manager不要。
- 明示で呼び出すときは「swarmで並列して」「swarmスキルを使って」と依頼する。払い出し型を使うときは「swarmの払い出し型で並列して」と依頼する。
- ※ frontmatter の `triggers` は本ライブラリの発火目安メモで、OpenCodeランタイムは解釈しない。実際の発火判定は `description` で行われる。

## 実行方式の判定(通常か多モデルか)

分割可否の判定(単一ツリー§1／払い出し型の規模判定)の直後に、作業の性質で実行方式を決める。3運用(単一ツリー／払い出し型／worktree-per-manager)のいずれでも共通。

- **通常**: 実装内容が確定し、touchesと受け入れ基準が明確な作業。ワーカーは領域ごとに分担して実装する(従来どおり)。
- **多モデル**: 設計判断・方針選択・トレードオフ検討など、同じお題に多様な案・方法を引き出したい作業。`skills/multi-model-ideation` の手順(R0→R1×N→R2×N→Final)で回す。managerがR0の視点設計に従い、同題をモデル違いのワーカーへ振る。振り方の定型は [references/multimodel-dispatch.md](references/multimodel-dispatch.md) に従う。
- **判定基準**: お題が「どれが正しいか未確定で対立案が要る」なら多モデル、「何を作るか確定し手分けできる」なら通常。迷う場合は通常を選び、多モデル化の要否だけチケットに記録して人間判断を仰ぐ(無断で高コスト化しない)。
- **コスト上限**: 多モデルは2N＋2(最大12セッション)を事前に申告する。承認なしの多モデル起動は禁止する。

## 前提(未設定では動かない)

並列には2階層(main→管理者→ワーカー)が必要。既定では深さ1で孫は起動できない。

1. `experimental.subagent_depth: 2` を並列開発するプロジェクトの `opencode.json` に設定する(トップレベルの `subagent_depth` はV1形式で、V2は警告のうえ無視する。必ず `experimental` 配下に書く)。
2. 管理者にワーカー起動許可(`subagent` action・後勝ち)、ワーカーには孫起動を拒否する。
3. 設定変更後は opencode を再起動し、管理者がワーカーを起動できるか試す。
4. agent定義（`experimental.subagent_depth`／manager／worker／reviewer／merger-judge）を変更した場合は、次回起動前に opencode を再起動すること（旧定義で動き続ける事故を防ぐ）。

詳細な設定例・権限の評価順・配置場所・検証手順は [references/swarm-setup.md](references/swarm-setup.md) を読む。払い出し型の詳細は [references/swarm-payout.md](references/swarm-payout.md) を読む。

## 手順(単一ツリー)

### 1. 分割可否の判定

- 作業を領域ごとに分割できるか確認する。依存が強く順序固定の作業は並列化しない。
- 共有部≥30% または 共有file≥3 に該当する作業は単一ツリーでも並列化せず、通常手順へ戻る(共有更新は直列化が必要なため)。
- 分割できない場合は通常手順へ戻り、その理由を1行で伝える。

### 2. 管理者とワーカーの用意

- 管理者1件(指示出し・統合用)とワーカー複数件(作業用)を決める。組み込み `general` または `explore` は孫起動を拒否するため、そのままでは管理者・ワーカーに使えない。専用エージェント(`.opencode/agents/` の `mode: subagent`)を用意する。
- ワーカーは作業範囲をファイル・ディレクトリで区切り、重なりを持たせない。

### 3. 並列実行

- 管理者が各ワーカーへ作業範囲・受け入れ条件・参照spec または designを渡して起動する。
- 進捗はファイル(タスクチケット等)で共有し、口頭のみで統合しない。

### 4. 統合と検証

1. 各ワーカーの成果を受け取り、競合・重複を解消する。
2. `powershell -File tools/agent/self-check.ps1` で検証する。
3. 失敗は該当ワーカーへ差し戻す(最大2回。超過は人間に相談)。

## 手順(払い出し型・概要)

1. 規模判定(起動条件)で払い出し型を選ぶ。
2. manager が `.swarm-worktrees/swarm/<slug>-<nn>` を払い出し(並列3以下・全体上限5・TTL60分)、worker を起動する。
3. worker は軽量検査(対象差分のlint+型+関連単体テスト)を済ませ、reviewer が合否のみ返す。
4. manager が順次 rebase して統合準備し、main が統合後にフル検証→人承認→マージ→掃除する。TTL回収の主体は main(10分無応答で切替)。掃除は証拠保全の後に行う。
5. 詳細は [references/swarm-payout.md](references/swarm-payout.md) に従う。

## 手順(worktree-per-manager・概要)

単一ツリーの並行編集ノイズ(未コミット干渉による検証変動)を避け、同一ファイル競合をworktree内に閉じ込める運用。

1. 土台確定: 未コミットを消化(commit/退避)し、分岐起点を固定してから払い出す。未追跡ファイルの一覧を確認し、作業対象ファイルが追跡済みか（未追跡なら起点コミットに含める判断）を記録すること。無関係な未追跡を残す場合はチケットに明記すること。
2. manager毎に `.swarm-worktrees/swarm/<slug>-<nn>` + branch `swarm/<slug>-<nn>` を払い出す(並列上限・TTL・掃除は払い出し型に準拠し、再定義しない)。
3. 同一ファイルを触るチケットは同一worktreeに束ね、worktree内で直列消化する。
4. managerは自worktree内で実装→検証→修正を反復し、チケットdone+worktree内検証OKで完了報告する。
5. 完了報告順に統合する:
   - managerがworktree内で `-Full -Strict` NG0を取得する(マージ可否判断の前提)。ただし雛形コメント・文書のみの軽微変更で、コード／ハーネス／スキル規範の改変がなく、reviewer静的監査OK＋worktree内Fast NG0の場合に限り、manager判断で省略できる。省略時はmerger-judgeが許容可否を明示判定する。
   - reviewer(監査専用・別セッション)がtouches逸脱・契約の静的監査を行う(merge-tree判断は含まない)。reviewerはgitを実行できない権限構成があるため、managerは発注時にdiff原文(git show相当)を添付して監査証跡を提示すること。
   - merger-judge(reviewerと別セッション)が(reviewer結果+worktree Full証跡+merge-tree無競合+チケット受入基準+下記judge入力ゲート)でマージ可否を決定する。
   - 可なら merger-judge が `--no-ff` でマージし、直後に `-Fast` を実行する。NG/要修正なら merger-judge が該当managerへ修正指示し、worktree内で再ループする。
   - main側はマージ直後に `-Fast` で確認し、mainの `-Full -Strict` はbatch閉じ時に集約する。NG時はrevert案を人間に提示し、承認後にrevertして再ループを指示する(mergerはrevertしない)。
   - reviewer/merger-judgeは短命・直列の判定セッションであり、並列上限5枠の対象外とする。
6. 規模判定は「起動条件」を継承する。権限・rebase・TTL回収の詳細は [references/swarm-payout.md](references/swarm-payout.md) に従う（規模判定は§0）。
7. 前提: `experimental.subagent_depth: 2`、manager/worker定義、merger-judge用の独立セッション。使わない場合(単独作業・小修正)は従来通り人承認でよい。
8. 移行措置: merger-judge決定＋人間が報告で却下可能の二重化を維持する。
9. 人間の役割: 報告受領・拒否権(問題があればマージ取消を指示。判断に期限は設けず、判断まで当該branchは削除しない)。push禁止(merger・manager・workerの別を問わず。人承認なしのpushは行わない)、main直commit禁止(マージコミット以外。人間承認後のみ・`bootstrap/`／閉loop文書の範囲を例外)、worktree削除は証拠保全後。
10. judge入力ゲート: merger-judge決定の前提として (a)当該版SKILLがmainにcommit済 (b)main clean (c)worktree内で `-Full -Strict` NG0証跡あり の3点を必須とする。未commitのドラフト権限ではマージしない。本運用: gate3点を満たさないマージは行わない。例外 (検証軽減・緊急等) は人間直指示＋チケット明記＋ボード再審査を必須とする。なお(b)のcleanは追跡対象ファイルのcleanを必須とし、無関係な未追跡ファイルがある場合は、非干渉であることの確認・チケットへの明記・judgeの明示許容を条件として例外として扱ってよい(厳密な完全cleanでない旨は申告に含めること)。
11. SSOT優先: 本SKILLとloop-specが衝突する場合はloop-specの `allow_*` が本SKILLより優先する。loop-spec旧文「マージは人間承認後」は、worktree-per-managerでは「merger-judgeがマージ→人間が報告で却下可能」の二重化として読む。
12. 検証一本化: 並列上限・TTLは2のとおり再定義せず [references/swarm-payout.md](references/swarm-payout.md) を参照する。順序は5のとおりworktree内Full前提→reviewer監査→merger-judge決定→マージ→直後Fastとし、検証はworktree Full 1回＋merger直後Fast、main Fullはbatch閉じ時集約、e2e単体再実行は禁止する（Full-Strict省略条件は5ただし書き）。
13. 検証上限と再実行禁止: merger直後Fastをもってmain確認とし、mainでの再実行を禁止する。1チケットあたりworktree Full 1回＋Fast 1回を上限とし、追加実行はチケット受入条件が明示要求する場合に限る。
   docのみ差分のcommit前検証は直近batch Fullで代用可(コード／ハーネス／スキル規範改変時はFast必須)。正当な生成物更新はrevertせずcommitに含め、gate cleanはcommit済みcleanで満たす。
14. 証跡規律: 「実行中」で終わるログは禁止する。NG時は自差分か他要因かを切り分け、件数変動は説明する。
15. CATALOG同期: 新規ファイルなしのためCATALOG変更不要見込み。`skills/swarm` 行の運用数表記「3運用」が本文の3運用(単一ツリー／払い出し型／worktree-per-manager)と一致することを `git diff -- CATALOG.md library/skills/*/SKILL.md`（対象は本SKILL）で確認する。
16. マージ締めの `git commit` は必ず `--no-edit` を付けること。bare `git commit` はエディタを開き無人運用で停滞するため禁止する。

### judge提出前プレフライト

既存手順（5の統合順・10のjudge入力ゲート・16の `--no-edit` 規律）は変えず、managerがmerger-judgeへ提出する前に次を満たすこと。1つでも欠ければ提出前に戻して直し、未達のままjudgeへ渡さない。

- (a) 到達性プローブ: worktree払い出し直後、manager／workerが当該worktreeパスをreadできるか疎通確認する（例: worktree内の既知ファイルを読めること）。到達できない場合は着手・提出を進めず、払い出し元へ到達不能を報告して再払い出し等を仰ぐ。
- (b) clean commit SHAの添付: judge提出物には、commit済みで作業ツリーがcleanなHEADのSHA（`git rev-parse HEAD`）を必須添付する。未コミット変更やSHAなしでの提出は禁止する（10のjudge入力ゲート (a)「当該版SKILLがmainにcommit済」・(b)「main clean」・13の「gate cleanはcommit済みcleanで満たす」と整合させる）。
- (c) ticket入りmerge-msgの事前検証: merger-judgeが実際に使うmerge-msgが、commit-msgフックの抽出ルールに掛かる形（branch＋ticket入り）になっていることを提出前に確認する。実在ルールは `.githooks/commit-msg`（雛形 `library/harness/hooks/pre-merge-swarm-commit-msg-sample`、手順書 `library/harness/hooks/swarm-pre-merge-setup.md`）に従う: (i) branchはMERGE_MSGから `swarm/<slug>-<nn>`（legacy `swarm/wt-<nn>` を含む）を抽出し、branch tipとMERGE_HEADの一致を確認する（明示がなければMERGE_HEADに一致する `swarm/*` tipが一意に特定できること。旧定型 `merge(swarm): wt-<nn>` のwt番号フォールバックあり） (ii) ticketは3段抽出（`swarm-gov-<nnn>` → `swarm-follow-<nnn>` → `<NNN>-<slug>`）のいずれかでMERGE_MSG内に含まれなければフックで拒否されるため、ticketなしのmerge-msgを提出物として想定しない (iii) `MERGE_HEAD` が無い通常コミットでは同フックは即終了（exit 0）であり、上記検証はマージコミットに対して行う。

### main進行チェックリスト（batch消化の順序立て）

既存手順（5の統合順・10のjudge入力ゲート・12〜16の検証／証跡／commit規律）は変えず、batchを回すmain側が次を順序立てること。新規定002（judge提出前プレフライト）・004（repo内worktree）・005（ticket定型msg）と重複させず、該当節を参照する形で使う。

- 承認点の事前列挙: 方針ゲート（touches変更・本体変更を伴う場合）→branch commit→マージ→maps追随commit→archive＋掃除の各承認点と、各承認で何が起きるか（払い出し→実行→統合→検証の順序）を図解（処理フロー・マーメイド等）で説明し、承認を得ること。図なしの承認要求はしない。包括承認はbranch commit＋maps追随までに限定し、マージ・archive・掃除は個別承認とする（9の人間二重化と整合）。
- merge-msgはticket定型で: マージ実行時は005の定型文（手順書 `library/harness/hooks/swarm-pre-merge-setup.md`）に従い、branch＋ticket入りのmsgで `--no-ff` 実行する（`--no-edit` 必須は16のとおり）。
- マージ直後のmaps差分確認: `git status --short` でmaps生成物（`docs/maps/`）の差分有無を確認し、生成物のみの差分は正当生成物として追随commitに含める（13の「revertせずcommitに含める」と整合）。差分内容が生成物以外を含む場合は追随せず切り分ける。
- batch閉じ時main Full-Strict集約: worktreeでFullを省略したbatchは、閉じ時にmain側で `-Full -Strict` を1回実行しNG0/BWARN0を確認してから完了扱いにする（12の集約・5ただし書きの省略条件と整合）。
- archive＋掃除の順序: 全チケットdone確認→フォルダごと `archive/` へ退避→進行中テーブル行削除→参照パス同時更新（tasks READMEの運用ルールに従う）→worktree・branch削除は証拠保全の後に行う。archive移動後はmapsを再生成(self-checkのbuild)し、生成物をarchive commitに含めること(maps追随commitとの統合可)。

## 失敗モードと対策

| 失敗モード | 対策 |
|-----------|------|
| 孫が起動できない(深さ不足) | `experimental.subagent_depth` が2か・再起動済みかを確認 |
| 管理者がワーカーを起動できない(権限) | 管理者の `subagent` 許可にワーカーIDが `allow` で入っているか・最後勝ち順かを確認 |
| 3階層より深くなる暴走 | ワーカー側に `subagent: * deny` を入れ、深さを2で固定 |
| 成果の競合・上書き | 作業範囲の事前分割と統合時の差分確認を省略しない |
| 分岐起点に未コミットが残る | 先にcommit/退避して起点を固定する。worktree-per-managerでは分岐後の混入を禁じる |
| 小さな修正で誤発火 | 起動条件の「使わない」に該当すれば本スキルを使わず通常手順へ戻る |
| 多モデル乱用(通常作業を多モデルで回しコスト増) | 実行方式の判定で通常を選び、迷いはチケット記録＋人間判断。多モデルは承認＋上限申告必須 |

## 制約

- OpenCode専用。他ツールでは使わない。
- `experimental.*` は将来変更・削除されうる。動かなくなったら公式Config/Agents/Permissionsの記述を再確認する。
- 本スキルは指示のみを提供する。深さ・権限の実設定はプロジェクトの `opencode.json` 側で行う。

## 前提条件

- 要 `harness-verify` パック（配布先 `tools/agent/self-check.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- references/ や loop-spec 側の旧 `verify.ps1` 表記は、本SKILLでは `tools/agent/self-check.ps1` と読み替える。
- 要: `tools/agent/self-check.ps1` は本ライブラリ内の検証実行用であり、スキル配布物としては配布対象外（複写しない）。
