# Work Log: M1-core

作業の時系列記録。後からの振り返り・改善のための一次ソース（生ログ置き場ではない）。

## 2026-12-19

- 目的の再確認: シナリオ生成基盤（ゲーム非依存コア）の整備が主目的。ゲーム組み込みは出力先の1つ。
- 計画作成: `README.md`（スコープ・契約・受け入れ基準・ゲート）。
- 監督ペルソナ定義: `supervisor-persona.md`。
- マルチエージェント運用: 監督（G1/G2 審査）→ 実装・テストを並列 → 評価 → verify。正式な L4 ループは loop-spec の承認が前提のため、今回は swarm 相当のサブエージェント分担で回す。
- ベースライン verify（変更前）: exit 0、`inspectionStatus=passed`（OK 4 / SKIP 6 / UNKNOWN 0）。SKIP は acceptance・eval・mutation・pyright・test-guard・web-ui（各ポリシー/未配置/未導入）。
- G1 監督レビューを起動（subagent: 読み取り専用）。
- G1 判定（Round 1）: **差し戻し**（[重大]: spec draft のまま進行／契約未定義）。記録: `reviews/G1-supervisor.md`。
- 対応: `contract.md` を新設し、README に契約節・例外記録・AC対応を追加。G1 Round 2 へ再提出。
- G1 判定（Round 2）: **条件付き承認**（[重大]2件は解消。契約の[警告]修正と architecture ルール追加が条件）。
- 対応（Round 2 反映）: contract.md に a/b対応・effects破壊性・重複ID・例外網羅・FilterResult型・truncated・max_uses・rng消費・null_weight型・深いコピー・永続化非スコープを追記。`architecture-rules.json` に selection→pool 禁止を追加。README の architecture 検証を `-FailOn warning` に変更。spec ヘッダーへ例外記録を追記。
- 次: 実装ワーカーと独立テスト作成ワーカーを並列起動（swarm相当）。
- テスト作成ワーカー完了: `tests/test_pool.py`（26関数・94ケース）と `tests/test_selection.py`（10関数・32ケース）で計126ケース。実行 `python -m pytest tests/test_pool.py tests/test_selection.py -q` → 126 passed（exit 0）。実装に合わせた改変なし（契約のみ参照）。
- 契約の曖昧点を追記で確定: `all_participants_here: false` は否定条件、`load_candidates` は `pool/pool.py` で公開、`mark_used` の不正 tick は `CandidateError`。
- 実装ワーカー完了。`python scripts/pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`（exit 0）。自作ファイルの ruff/mypy は OK。
- 検証で見つかった問題と対応:
  1. `tests/test_pool.py` の mypy 12件 → テスト作成ワーカーへ差し戻し（修正中）。
  2. `all_participants_here` の false 意味 → 実装ワーカーが契約準拠に修正（true=同席 / false=非同席）。
  3. `tools/agent/review-architecture.ps1` が配置レイアウトで動作不能だった（`ReviewCommon.psm1` の探索パス誤り＋UTF-8 JSON の文字化け）。フォールバックに `$PSScriptRoot\review\` を追加し、`Get-Content -Encoding UTF8` に修正（ハーネス側の最小修正）。
  4. 層外ファイル（`scripts/pool_demo.py`、`tests/test_selection.py`）の層誤分類2件 → `docs/architecture-rules.json` の `allowed[]` に理由付きで正式登録。再実行で exit 0（Tier1 0）。
- フレーク観測: `tests/test_server_guards.py::test_postは不正なcontent_typeと不正なnを拒否する` が全件実行時のみ 2 回失敗（WinError 10053 ConnectionAborted）。単独・部分実行・再実行では緑。仮説: 403/415 応答時に要求ボディを読み切らないため Windows ソケットが RST を返す競合。再発条件は未確定のため記録のみ（server.py は本増分の外）。
- テスト作成ワーカーの差し戻し対応完了: mypy 12件→0件（None ガードで解消、表明は弱めず）、`all_participants_here: false` の4ケースを追加。`tests/test_pool.py`＋`tests/test_selection.py` = 130 passed。
- 全体検証（G2 前）: `powershell -File tools/agent/verify.ps1` → inspectionStatus=passed（OK 4 / SKIP 6 / UNKNOWN 0、pytest 169 passed）。`python scripts/pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`。architecture → Tier1 0 / exit 0。
- G2 監督レビューを依頼（実装・テスト・契約・ハーネス修正・allowed[] の妥当性）。
- G2 判定: **条件付き承認（[重大] 0件）**。記録: `reviews/G2-supervisor.md`。
  - [警告] 6分類（RecursionError 漏れ、DSL検証テスト、pool検証系、pending型検証、selection rng/id、effects型）→ 契約に例外・制約を追記し、実装・テスト両ワーカーへ差し戻し。
  - [提案] `slot` は保留（メタデータとして明記済み）。BOM 付き JSON は拒否を契約化。spec の approved 化は人の承認待ちとして維持。
- G2 条件対応のテスト追加完了: 15件追加（test_pool 13 / test_selection 2）。mypy 0件。pytest は 159 passed / 1 failed。
- 失敗1件 `test_効果の適用_型不正はCandidateError`（文字列キーの feelings を拒否していない）→ 契約の「型不正」解釈として妥当なため、実装にキー型検証を追加するよう差し戻し。
- 最終再検証（G3 候補）: `verify.ps1` → inspectionStatus=passed（**199 passed**、ruff/format/mypy OK）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`。
- G3 最終判定を監督へ依頼。
- G3 判定: **承認（[重大] 0 / [警告] 0）**。記録: `reviews/G3-supervisor.md`。M1-core 完了。
- 次増分フォローアップ確定: slot の整理 / 47パラメータテスト分割 / 層外分類の上流改善 / ハーネス修正のライブラリ還流 / spec の approved 化（M2 の前提ゲート）。
