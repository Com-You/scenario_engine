# 確認ターン詳細（ターン0〜2・4〜5の表と手順）

本体 SKILL の骨格と併用する。**承認前に配置しない**。提案表 → まとめて Yes／差分修正。

## ターン0: マスター解決

1. カレントに `library/structure.json`（または `library/CATALOG.md`）があればそこをマスターとする
2. 無ければ隣・親・名前に「エージェントセットアップ」相当を探す
3. それでも無ければ **「マスターライブラリ(元ネタ置き場)のフォルダパスは?」** と質問して確定する
4. 以後の CATALOG / structure.json / 元ネタ参照はそのパス基準

対象プロジェクト（パス・新規/既存）と使用ツール（検出不可時のみ質問）もここで確定する。

## ターン1: 業態・業界

- 既定は **システム開発**（業界ドメインなし＝`domain` 非配布）
- 業界がある場合は `library/domain/<業界>/` の有無を見て導入候補にする
- 例: コンテンツ制作 / ゲーム開発 / AIモデル開発 / 単一HTMLツール / 金融 など

## ターン2: スキルパック確認

structure.json の optional / by-industry を踏まえ、**1枚の提案表**で確認する。

| パック | 推奨 | 備考 |
|---|---|---|
| skills-core / phases / doc-templates / harness(always 分) / rules-core | （常時・確認不要） | 最小土台（verify/secrets/brief/audit/proofread/doc-*/pre-commit secrets） |
| skills-style | システム開発なら **Yes** | tdd / cause-effect-graph / security-review / brainstorming / api-inventory / implementation-format-check / complexity-check（既定advisory・測定とゲート運用） / ast-grep / alloy（本体含む） / metacognitive-revision |
| Docker実行基盤 | システム開発・安全な委譲（KiloCode等）・環境隔離なら **Yes** | `harness-docker`（`docker-harness`＋`docker-root-dockerignore`）。Linux/macOS環境やBash実行にも対応。`run-in-container.sh` / `.ps1` 経由でコンテナ内実行可能 |
| Alloy検証基盤 | 状態機械・遷移・不変条件・時相(bounded)の言及があれば **Yes** | `harness-alloy`＋Docker実行基盤（`docker-harness`）を併せて選択。**bounded（`for N steps`）のみ可**。complete/unbounded要なら対象外と明記し別ADR誘導 |
| harness-review | システム開発なら **Yes** | review-all 一式 + RouteScanner + build-api-inventory。pre-commit はコメント解除 or `pre-commit-with-review` |
| skills-mutation + harness-mutation-adapters | テストの検知力（mutation score）を測りたい・テスト品質を数値化したいなら Yes（ふつうは No でよい） | ミューテーションテスト導入・運用スキル＋Python/TS実言語アダプタ。Python自作は依存ゼロ。TS Stryker・Python cosmic-rayラップを使う場合は各言語ランタイムの追加が人承認必須。未導入でも verify は SKIP するだけで壊れない |
| skills-content | 業界=コンテンツ制作なら Yes | by-industry |
| skills-game | 業界=ゲーム開発なら Yes | by-industry |
| skills-doc-governance + doc-templates-doc-governance | ADR運用するなら Yes | optional |
| skills-library-api + harness-lib-api-docs + harness-lib-api-changelog + harness-lib-api-semver(+helper) + rules-library-api (+doc-templates-library-api) | ライブラリ開発なら Yes | library-api-docs / library-semver-check / library-changelog + lib-api ハーネス + 契約ルール + テンプレ3種 |
| skills-kilocode | KiloCode CLI（無料モデル枠）を安全なサンドボックスで委譲するなら Yes | `kilocode-cli` スキル。Git Worktree + 受領分離型 Approach A で安全に自動委譲 |
| mcp-server | **No** | 明示 Yes のみ |
| harness-external-tools | **No** | 明示 Yes のみ |

差分修正だけ受け取り、未選択の optional / 非該当 by-industry は計画に入れない。

## ターン3.5: コマンドガード（任意・推奨）

- 検出ツールごとに `library/harness/hooks/*-hooks-sample.json` を使って危険コマンドをブロックする command guard を有効化するか確認（推奨 Yes）
- Yes の場合: `tools/agent/check-command.ps1` + `tools/agent/command-policy.json` は always 配布済みのため、ツール別 settings（`.cursor/hooks.json` / `.claude/settings.json` / `.opencode/settings.json` / `.agents/hooks.json`）へサンプルをマージ
- No の場合: `.githooks/pre-commit`（scan-secrets）のみで運用

## ターン4: AGENTS.md【要編集】下書き確認

- AGENTS-template をベースに、概要・技術スタック表・検証コマンド・**詳細ルール（採用分のみ）** の下書きを見せる
- 詳細ルールは rules-core + ターン3で Yes のもの（+ rule-authoring 新規）だけ。未採用の言語 rules は載せない
- 差分修正を受け取る
- **配置に進む前提（未埋めならターン4に留まる）**: 次の3点が埋まっていること
  1. プロジェクト概要（名称・目的）
  2. 技術スタック（言語ほか主要行）
  3. 検証コマンド（`verify.ps1` 行。必要なら個別テスト行も）

## ターン5: 計画表 → 最終承認 → 配置 → verify

1. 採用計画表を見せる: `| 区分 | ファイル/カテゴリ | 流用/新規 |`
2. **最終承認されるまで配置しない**。ターン4の要編集3点が未埋めなら配置に進まない（残作業にも回さない）
3. 配置: **`library/structure.json` の categories に従う**（ハードコードしない）
   - `distribute`: `always` / `by-tool:<tool>` / `by-industry:<業界>` / `optional`（ターン2–3で Yes の id のみ）
   - `members`: 列挙子だけ配置（skills-* / rules-*）
   - `<skill-path>`: opencode=`.opencode/skill/`、Claude=`.claude/skills/`、Cursor=`.cursor/skills/`、Codex=`.codex/skills/`
   - `agents-template` はコピーせず、ターン4で承認した内容で AGENTS.md を生成（既存があればマージ方針を確認）
   - `docs/templates/glossary-template.md` → `docs/glossary.md` を初期化
   - プロジェクト直下に `.agent-setup/config.json`（雛形: `docs/templates/agent-setup-config-template.json`）を初期生成（親ライブラリURL・projectRepo・ターン1〜3で選定した distribution を反映）
4. `powershell -File tools/agent/verify.ps1` を実行して報告（Linux/macOS+pwsh は `pwsh -File tools/agent/verify.ps1`、Docker環境は `./docker/run-in-container.sh -c verify.ps1`）。任意: `powershell -File tools/agent/context-audit.ps1` で【要編集】残留等を点検
5. 残作業: git/CI、`mcp-server` なら `npm install`。`harness-review` なら pre-commit の `review-all -Fast` 有効化（コメント解除 or `pre-commit-with-review`）

## 前提条件

- 要 `harness-hooks-check-command` パック（配布先 `tools/agent/check-command.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-hooks-command-policy` パック（配布先 `tools/agent/command-policy.json`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-verify` パック（配布先 `tools/agent/verify.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-context-audit` パック（配布先 `tools/agent/context-audit.ps1`）。未導入時は配布漏れ（init-project で再配布）。
