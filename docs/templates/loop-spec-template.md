---
goal: <ゴール名>
status: draft / approved / done
level: L1 / L2 / L3 / L4
max_iterations: 20
no_progress_limit: 3
budget: <概算上限。例: トークン数 or 金額> <!-- 無料枠は有限。枠枯渇時は manager 吸収を先に検討する（詳細は agent-usage/loop スキル参照） -->
time_limit: <時間上限。例: 8時間 / 3営業日>
completion_signal: LOOP_DONE
checkpoint_policy: none / commit-per-iteration / worktree
allow_commit: false
allow_push: false
allow_deploy: false
created: YYYY-MM-DD
handoff_from: <!-- 例: 人が spec/design まで固めたあと L3 へ。空なら新規 -->
---

# Loop Spec: <ゴール名>

<!-- 地図JA注記: scan の extract_md_lead はこの見出し直下の最初の段落を取得します。新規作成時は <...> を日本語1〜2文で記入してください。段落自体を空欄にした場合は scan で unknown 扱い（日本語率の分母から除外）になります。 -->

> **レベル**: L1=付き添い / L2=区間自動+エージェントreview / **L3=ボード必須の常用無人** / **L4=L3+allow_***（稀）。旧「ボードなしL3」は L2 扱い。
> **loop-spec の初回 approved・level 変更（ハンドオフ／昇格）は常に人間必須。** level を口頭だけで変えない。
> **L3/L4** は `docs/loop/<ゴール名>-board.md`（persona-board-template）必須。ボード凍結も人間必須。
> `allow_*` は **L4 のみ**有効（既定 false）。allow を true にする変更も人間必須。依存追加は常に人。破壊的 git は常時禁止。
> ハードリミットは反復数 / time_limit の2層(+ no_progress 等)。budget は宣言値(実測突合しない。コスト JSON / ログで人が確認)。
> `completion_signal` / `checkpoint_policy` / `no_progress_limit` は外側ループ(loop-runner)用。commit-per-iteration は allow_commit=true（L4）のときのみ。worktree は `.loop-worktrees/<slug>` に隔離し branch=`loop/<slug>` で走行。マージ・worktree 削除は **人間承認後**にエージェントが実行する（承認前はしない）。
> **制御面と記録面**: 本ファイルの frontmatter・完了条件は制御面。反復ログは `docs/loop/<ゴール名>-iterations.md` へ追記し、本ファイルの frontmatter をエージェントが書き換えない。ただしM5充足後の閉loop更新は人間承認後に限りエージェントが実行できる。

## ゴール
何を達成したら完了か(2〜3行)。

<!-- 記入例: 顧客管理Webアプリを Azure App Service に公開し、顧客登録〜一覧表示が動く状態+README/デプロイ手順書まで整える -->

## デプロイ対象
- 種別: Webアプリ(PaaS) / コンテナ(Docker) / ライブラリ・CLI配布 / オンプレ・その他 <!-- 例: Webアプリ(PaaS) -->
- 宛先・URL: <!-- 例: Azure App Service (https://<app>.azurewebsites.net) -->
- デプロイ手順書: `docs/deploy/<ゴール名>.md`(`doc-templates/deploy-template.md` から生成)

## マイルストーン
- M0(Walking Skeleton): 最小構成をデプロイ可能にする。どこまで? → (例: トップページ表示 + ヘルスチェック)
<!-- 記入例: M0=雛形アプリをPaaSへデプロイしてURL到達 / M1=顧客登録API+画面 / M2=一覧・検索 -->

## 完了条件
- [ ] `docs/tasks/<対象>/` の全タスクが done
- [ ] `docs/tasks/<対象>/` を `docs/tasks/archive/` へ退避し索引を更新（`docs/tasks/README.md` の進行中テーブルから行削除＋`archive/README.md` へ追記。現役チケットからの参照パスも同時更新）
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] 受け入れスイート緑（対象ありの場合。`acceptance` プラグイン既定offのため `-SetPlugin acceptance=on` での確認を含む）
- [ ] README 更新(概要 / アーキテクチャ / 進捗 / ドキュメントマップ)
- [ ] 全体設計書更新(docs/design/system_architecture.md 等。システムレベル変更時は必須)
- [ ] 機能文書(spec / design / tasks)と実装の一致確認(陳腐化チェック)
- [ ] 状態機械・遷移・不変条件がある場合: Alloy 検証結果を design に記録（全run SAT／全check UNSAT。該当なしは N/A）
- [ ] 用語集(glossary.md)/ ナレッジ(docs/notes/)への新規知見の反映(E2E生ログのダンプではない)
- [ ] `.env.example` 整備(環境変数の一覧と説明)
- [ ] デプロイ手順書完成(前提/環境変数/手順/動作確認/ロールバック)
- [ ] リリース前チェック(release スキル)通過
- [ ] Retro 完了(`docs/loop/<ゴール名>-retro.md` 作成、反映提案の提示)
- [ ] M5充足後に人間承認を経て `status` を `done` へ更新しコミット（閉loop）

## 検証方法
- 基本: `tools/agent/verify.ps1`
- e2e: Full 実行への内包を正とし、単体での再実行はしない
- cost JSON: runner 利用時は自動記録。対話時は停止・完了時のみ1本記録する（詳細は agent-usage/loop スキル参照）
- 追加の実地確認: (例: 実際に起動して主要操作を確認)

## 停止条件
- 同一原因の verify 失敗が 3 回連続
- 進捗ゼロ反復が `no_progress_limit`(既定 3)連続(git 作業ツリーと tasks done 件数の両方が不変。非 git は done のみ。要判断として停止)
- loop-spec frontmatter の走行中改変検知(`spec_tampered`)
- spec/design への差し戻しが必要な判断(曖昧性)
- 反復上限(max_iterations)到達
- 危険操作(commit / push / 依存追加 / デプロイ実行)の承認が必要（L4+有効な allow_* を除く）
- L3/L4: ボードが合意できない

## ハンドオフメモ
<!-- 例: 2026-09-07 人が design まで approved → ボード凍結 → level を L3 に人承認。allow_* はすべて false -->

## ワークフロー構成(任意)
<!-- 単一ループで完結するならこの節ごと削除する。ノード分割は「責務分割 / 並列 / 権限分離 / 戻り先複数」のうち 2 つ以上該当する時のみ(agent-usage スキル参照) -->
| ノード | 責務(1つ) | 判定方法 | 成功時の行き先 | 失敗時の戻り先 |
|---|---|---|---|---|
| (例) 実装 | タスク 1 件の実装 | verify.ps1 | レビュー | 自身へ(失敗ログ付きリトライ、3 回で人間へ) |
| (例) レビュー | 差分レビュー | review フェーズ+フレッシュ文脈 | 完了報告 | 実装へ(指摘一覧付き) |

- 共有 State: docs/tasks/ と `docs/loop/<ゴール名>-iterations.md` に集約し、ノード間の新規ファイルは増やさない
- 追跡ファイル消失の早期検出（任意・運用手順）: 各修正直後に `git status --porcelain` と `git diff --stat` をスナップショットとして iterations に転記する。次スナップショットで消失を検出したら `git reflog` / `git fsck` で復旧を試みる。commit 頻度は変えない（`commit-per-iteration` 維持）。次回再発したら per-fix 化を検討する

## 割当表
チケット毎に1行を記録する。

| チケット | worker | モデル | 理由 | 差戻し数 | verify回数 |
|---|---|---|---|---|---|
| (例) T-001 | (例) 実装担当 | (例) <モデル名> | (例) 小規模修正のため | 0 | 0 |

- 並列計画: touches の重なり行列を作り、重なるペアのみ直列化する（詳細は agent-usage/loop スキル参照）

## 反復ログ
記録面は分離ファイル `docs/loop/<ゴール名>-iterations.md`(loop-runner が無ければ作成)。本節は参照用ポインタのみ。旧運用で表が残っている場合は session-brief が互換読取する。

| # | 日時 | 対象タスク | verify結果 | 次アクション |
|---|---|---|---|---|
| → | 追記先は `<ゴール名>-iterations.md` | | | |
