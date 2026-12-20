# 再配布モード(「ライブラリから更新」)

ライブラリの最新内容を、このプロジェクトへ反映するモード。本体 SKILL から本ファイルを読んだときだけ実行する。

**設定ファイルベース配布**: `.agent-setup/config.json` の `agentLibrary` を参照し、`tools/agent/distribute-from-remote.ps1` で一時クローン→配布→削除を実行する（CLI > 設定 > 既定の優先順位。認証経路をログ出力）。リモート運用の正本はライブラリ側の仕様（`docs/spec/dual-repo-config.md`）。設定なしの場合は `-RepoUrl` 直指定も可（ホストの gh/SSH 認証を使用）。

1. **比較**: `library/structure.json` の categories に従い、各 dest の配布済みファイルとライブラリ側 src を内容比較する。**可能なら機械差分を取得してから提示する**: プロジェクト側からは配布済みの `powershell -File tools/agent/distribute-from-remote.ps1 -Destination <プロジェクト> -Mode update`（リモート比較・更新）を実行するか、またはローカルのマスターライブラリパスを指定して `powershell -File <MasterPath>/library/harness/compare-distribution.ps1 -Destination <プロジェクト> -LibraryRoot <MasterPath>` を呼び出す。changed / added / stale(残骸候補)を分類出力し、`-ResultFile <path>` で集計 JSON も取得できるので、この結果を読み上げて次ステップへ進む(業界・ツール未指定時は導入時の実績を自動引継ぎ)。マニフェストが無い場合は手動比較にフォールバックし、init-project.ps1(v5 以降)の再実行でマニフェスト整備を提案する
2. **改名・削除残骸の検出**: マニフェストに記録があるがライブラリ側 structure.json の現行配布対象に存在しないファイル(= ライブラリで改名・削除された項目)を一覧化し、**削除候補として提案する**(自動削除はしない)。compare-distribution の stale 出力がそのまま使える
3. **差分一覧の提示と移行ガイドの抽出**:
   - **移行ガイドの確認・提示**: プロジェクト側の旧バージョン（`docs/templates/.library-version` または `.library-manifest.json` の `structureVersion`）からライブラリ最新バージョンまでの間にある各バージョンについて、ライブラリの `CHANGELOG.md` を走査する。
   - `### ⚠️ 移行が必要な事項 (Breaking Changes / Migration)` セクションが存在する場合はその内容をすべて抽出し、**差分適用前にプロジェクト側エージェント/利用者に必ず読み上げ・提示して注意を促す**。破壊的変更（例: v43 verify が lint のみ・`[UNKNOWN]` を exit 1 にする）や設定形式・パス変更がある場合、プロジェクト側で必要な手動対応を案内する。
   - **ファイル差分の提示**: 更新が必要なファイルを一覧表示し、方針(全上書き / 個別選択)を質問する。**プロジェクト側で手編集された変更が消える可能性がある旨も警告する**。可能な場合は**カテゴリ単位の部分更新**(例: 「rules のみ」「doc-templates のみ」)を提案し、全一括より優先する。
4. **反映**: 承認後に該当カテゴリ・ファイルのみ上書き(-Force 相当)。AGENTS.md は保護のため自動上書きせず差分マージを提案する。手動マージ完了後は `apply-distribution.ps1 -AcknowledgeAgents` でマニフェストハッシュを同期する
5. **検収**: 反映後、プロジェクト側で `powershell -File tools/agent/context-audit.ps1 -LibraryVersion <ライブラリの structure.json version>` を実行し結果を報告する(WARN / NG の解消手順を併記。全件適用時は新バージョンで一致、部分適用時は維持された `structureVersion` を基準に検収され版整合 WARN は発生しない)
6. **記録**: 反映した structure.json の version をプロジェクト内に記録する(`docs/templates/.library-version` ファイル)。**マニフェストも最新の配布内容で更新する**(apply-distribution.ps1 または init-project.ps1 の再実行で自動更新される。部分適用時は旧 `structureVersion` が維持され、目標版 `partialVersion` と残差分件数 `remainingDiffCount` が記録される。全差分適用完了で最新版へ昇格)
7. **報告**: 更新ファイル一覧と残作業(opencode 再起動等)を出力

## 対話アップデート（「ハーネスの最新化」「ハーネスをアップデート」）

clone から適用・後片付けまでを対話で進める手順。上記1〜7の手動版に代わり、機械部分はスクリプトが担う。判断（有用・不要）はエージェントが提示し、ユーザーが選択する。

1. **対象確認**: プロジェクトパスを確認（省略時はカレント）。既定範囲は配布済み全体を分類提示（ハーネス優先表示）。「ハーネスのみ」等の絞り込み指定があれば `-Categories` 相当に反映する
2. **clone＋比較（保持）**: `powershell -File tools/agent/distribute-from-remote.ps1 -Destination <プロジェクト> -Mode update -NoCleanup -ResultFile <一時JSON>` を実行する。clone は残し、出力の `clone-kept:` パスを記録する。`-ResultFile` には候補一覧（changed／added／stale の path＋category）と版が入る
3. **分類提示と移行ガイド案内**: ResultFile を読み、次の4群に分けて提示する。既定は配布済みカテゴリの差分のみ（未導入 optional は期待集合外のため候補に出ない旨を一言添える）。また、プロジェクトの適用バージョンから最新バージョンまでの `CHANGELOG.md` 内「`### ⚠️ 移行が必要な事項 (Breaking Changes / Migration)`」を抽出し、移行時の注意点・必須アクションを合わせて提示する
   - **更新推奨**（changed の常時配布）: `CHANGELOG.md` の該当版節を引用し、理由付きで提示する
   - **新規有用候補**（added）: 何が増えたか・有用性判定を付けて提示する
   - **残骸**（stale）: 削除提案のみ（自動削除はしない）
   - **対象外の明示**: 未導入 optional・配布対象外は候補に出ないことを伝える
   - プロジェクト側の手編集が消える可能性がある旨も警告する
4. **対話選択**: 方針を質問する（全推奨適用／カテゴリ単位／個別選択／見送り）。AGENTS.md が候補に入った場合は差分マージ提案に回す（自動上書きしない。手動マージ後に `-AcknowledgeAgents` でマニフェスト同期）
5. **適用**: `powershell -File <clone>/library/harness/apply-distribution.ps1 -Destination <プロジェクト> -LibraryRoot <clone> -Paths "a/b.ps1,c/d.ps1" / -Categories "harness-*"` を実行する（複数指定はカンマ区切り。`-DryRun` で事前確認可）。スクリプトがバックアップ→コピー→マニフェスト更新まで行う。AGENTS.md・stale は適用されない
6. **検収**: 適用スクリプト内の `context-audit` 結果を報告する（WARN／NG の解消手順を併記。全件適用時は最新版、部分適用時は維持された `structureVersion` を基準に検収され版整合 WARN は出ない。部分適用で `partialVersion` が残存する場合は未適用差分がある旨を案内し、必要に応じて残り差分の適用または `AGENTS.md` マージ後の `-AcknowledgeAgents` 実行を促す）
7. **後片付け・報告**: clone を削除する。`-ResultFile` で作成した一時 JSON も削除する。更新ファイル一覧・バックアップ場所・残作業を出力する

<!-- 出典: ストーリー制作基盤・ハーネス還流 (2026-10-12)。`-ResultFile` 一時 JSON の削除明記が本体。 -->

## 前提条件

- 要 `harness-distribute-remote` パック（配布先 `tools/agent/distribute-from-remote.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要: 配布先での `tools/agent/distribute-from-remote.ps1 -Mode update`、またはローカルマスター（`<MasterPath>/library/harness/compare-distribution.ps1`）の実行環境（`compare-distribution.ps1` 単体は配布対象外のため、配布先単独ではリモート経由またはマスターパス指定で実行）。マニフェスト未整備時は `init-project.ps1 -ListOnly` による代替も可。
- 要 `harness-context-audit` パック（配布先 `tools/agent/context-audit.ps1`）。未導入時は配布漏れ（init-project で再配布）。
