---
name: review
description: コードやドキュメントの差分を規約・品質・セキュリティ観点でレビューし、重要度付きの指摘一覧を出す。Use when reviewing diffs, specs, designs, or pull requests.
triggers:
  - 差分レビュー時
  - reviewして
---

# 05-review: レビュー

## 目的
spec/design/コードの差分を厳格かつ建設的にレビューする。**指摘のみを行い、自分では修正しない。**

## 手順
0. `powershell -File tools/agent/review-all.ps1` が存在する場合は実行し、`docs/.review-all.json` を確認する（未導入の場合は観点リストに基づく目視・手動レビューにフォールバックする。`tools/agent/review-all.ps1` は `harness-review` optional パック導入時のみ存在）。(`review-contract` の OpenAPI↔フロント乖離結果も含む)。`tier2` 件数に関わらず `Tier3` 観点(1正確性/4ドキュメント整合性/6保守性の 👀 部分)は1項目ずつチェックリストに `v` を入れる（汚染防止のため `Tier2` 多数でも `Tier3` をスキップしない）。**機械ゲートの緑は `重大` ゼロを意味する**（ADR-007: 重大度とゲート基準）。`警告` は既定では止めない。厳しい CI は `-FailOn warning`。対象外ディレクトリ混入で全体NGのときは `-Exclude <パターン>`(集計から除外)または`-ChangedFiles <変更一覧> -ChangedGate`(変更分のみでゲート判定、内訳は集計JSONの scope に記録)を使う。除外が定番化したら `docs/review-exclude.json`(`exclude`配列。テンプレは `docs/templates/review-exclude-template.json`)に書いて永続化する(CLI指定とユニオン、設定壊れは警告して無視)。
1. `AGENTS.md` と `.agents/rules/`(含む `.agents/rules/api-contract.md`) を読み、評価基準を把握する。
2. 対象の差分(`git diff` / `git log --oneline -10`)と周辺コードを読む。
3. spec/design の受け入れ基準と照合し、意図からのズレを見つける。

## 観点(優先度順)

> **対応言語サマリ**: `verify.ps1` は Node/Python/.NET/Go ✅(Java等 ❌)。`review-security` Tier1 は4言語 ✅、Tier2 A01(認可漏れ)は RouteScanner 4言語 ✅、A03(SQLi)は4言語 ✅。`review-architecture` は Node ✅/Python ✅/.NET ⚠️(forbidden grep)/Go ⚠️(forbidden・optional go-arch-lint) — ADR-005 phase2 採用。未対応言語では該当の 🤖 項目は 👀目視のみ(常に `[SKIP]` で沈黙、誤検知しない)。環境は Windows ✅ / Linux pwsh ⚠️(コード修正済み・実機再検証待ち)。詳細は `README.md:対応言語・環境` 参照。

1. **正確性**: ロジック誤り、境界値、null/エラーハンドリング、競合状態。分岐が多いロジックでは原因結果グラフ/決定表との照合で組み合わせ漏れがないか確認する(`skills/cause-effect-graph`, `.agents/rules/testing-policy.md`) — 🤖 決定表カバレッジは `review-all.ps1` で機械検出済み。組み合わせの論理的妥当性自体は 👀目視。状態機械の到達性・不変条件は `alloy` スキルで検証できる（任意）。design に検証記録がある場合は記録と再実行結果の一致を確認する（再実行可。不一致は [重大]）。実装の遷移系と検証済みモデルの対応を確認する（SAT≠実装保証に注意。対応が取れなければ [警告]）。記録が無いのに状態機械がある場合は [提案] として指摘する（任意のため [重大]/[警告]にしない）。追記実例は `alloy スキルの references/cycle-usage.md`。
2. **セキュリティ**: 秘密情報の混入、外部入力の未検証、認可漏れ(.agents/rules/security.md) — 🤖 `review-security.ps1` のtier1/tier2を先に確認。詳細監査は `security-review` スキルへ。**Tier1は4言語 ✅、A01は4言語 ✅、A03は4言語 ✅**
3. **テスト**: 受け入れ基準に対応するテストの有無と妥当性(.agents/rules/testing-policy.md)。決定表が存在する場合は全列がテストでカバーされているか、ドントケアの根拠が妥当かを確認する — 🤖 決定表カバレッジは `review-all.ps1` で機械検出済み。ドントケアの妥当性は 👀目視
4. **ドキュメント整合性**: 影響を受ける spec / design / README / 全体設計書 / glossary / docs/notes(知見のみ。E2E生ログの有無は見ない) が更新されているか。実装と矛盾する記述・陳腐化した進捗が残っていないか(AGENTS.md「ドキュメント完成基準」)。原因結果グラフ/決定表と実装の整合性も含む — 👀目視
5. **規約**: 命名・構造・スタイル(.agents/rules/coding-style.md) — 🤖 lint相当は `verify.ps1` で機械判定済み(Node/Python/.NET/Go ✅)。命名・構造の妥当性は👀目視
6. **保守性**: 重複、過剰な複雑さ、無関係な変更の混入 — 🤖 レイヤー依存方向違反は `review-architecture.ps1` で機械判定済み(ルール宣言時のみ: Node ✅/Python ✅/.NET ⚠️ forbidden/Go ⚠️ forbidden・optional go-arch-lint、ADR-005)。意図的例外は `docs/architecture-rules.json` の `allowed[]`(`reason` 必須)へ追記し、以降は抑止されて再通知しない。🤖 不可視文字(ゼロ幅等)は `review-all.ps1` → `check-proofread -InvisibleOnly` で検出済み(削除はしない)。重複・過剰な複雑さは👀目視
7. **APIコントラクト**: OpenAPI 定義とフロント呼び出しの乖離(.agents/rules/api-contract.md) — 🤖 `review-contract.ps1`(定義無しは `[SKIP]`。GraphQL/proto は将来)。プロパティ意味の不一致は 👀目視

## 出力形式
```
### サマリー
(全体評価を1〜3文)

### 指摘
- [重大] <ファイル>:<行> — 問題と修正案
- [警告] ...
- [提案] ...

### 結論
承認 / 修正後に承認 / 差し戻し + 理由
```

重大=バグ・セキュリティ、警告=規約違反・テスト不足、提案=改善余地。

<!-- 出典: LLM中継ゲートウェイ案件還流 (2026-10-06) -->
## 並列レビューボード（観点が多いとき）

観点（上記1〜7）を1人で順に回す代わりに、観点ごとに独立したレビューを同時投入してよい。
ペルソナ定義は新設せず、上記7観点をそのまま役割として割り当てる
（例: 正確性・テスト担当 / セキュリティ担当 / 保守性・規約担当）。
同時投入数は `skills/agent-usage` の並列化節に従う（3〜5枠に収める。観点は束ねて枠内に収める）。

### 判定プロトコル

- 観点ごとの出力は既存の出力形式（`[重大]/[警告]/[提案]`＋`ファイル:行`）に従う。
- 各観点は末尾に結論を1行で出す：`PASS` または `NEEDS-FIX`（`[重大]` 残存時）。
- 集約判定：全観点 `PASS` なら承認。1つでも `NEEDS-FIX` なら修正後に承認。

### 有界ラウンド

1. 初回は全観点で回す。実績上、実欠陥の大半は初回で検出される。
2. 2周目以降は `NEEDS-FIX` だった観点のみ再審査する（`PASS` 済み観点は再投入しない）。
3. 上限3周とし、収まらなければ設計（spec/design）に戻す。4周目の審査投入はしない。

### 差分ゲート（審査前）

- 審査に出す前に `git diff --stat` で対象外混入を確認する。別作業の未コミット変更が混ざった差分は審査に出さない（作業単位でコミットして区切ってから回す）。
- やむなく混在する場合は、審査対象ファイルの一覧をレビュー指示に明記する。

> **対応言語メモ**: `review-security`/`review-architecture`/`review-backend`/`RouteScanner` の機械検出は対応言語が限定される。Python / JS・TS / .NET / Go で機械検出あり。.NET / Go は Tier1 + Tier2(A01/A03) まで。architecture は ⚠️(forbidden grep)、backend / A09 は制限あり。未対応言語では該当項目は 👀 目視のみ。詳細の正本は `README.md`「対応言語・環境」（`docs/design/multi-language-support.md` は経緯）。ツール未導入時は `[SKIP]`。

## 次のアクション（次の一言）
レビューが完了しました。指摘事項を修正する場合は「**implementして**」、リリース準備に進む場合は「**releaseして**」とお伝えください。
