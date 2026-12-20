---
name: cause-effect-graph
description: 原因結果グラフで仕様の入出力論理をモデル化し、決定表へ変換してテストケースを網羅的に導出する。分岐・組み合わせが多い機能の仕様検証とテスト設計で使う。Use when testing complex business logic with many input combinations or when spec has branching rules that need systematic coverage.
metadata:
  triggers:
    - 原因結果グラフ
    - 決定表
---

# 原因結果グラフ (Cause-Effect Graph)

## 目的

仕様の「原因(入力条件)」と「結果(出力・動作)」の論理関係をグラフで可視化し、制約を付与した上で決定表へ機械的に変換する。組み合わせ漏れ・制約矛盾・仕様不備を実装前に検出し、`tdd` のテストケースを網羅的かつ最小数で導出する。

## いつ使うか

- `specify` / `design` で分岐・組み合わせが多い仕様を扱うとき
- `tasks` 分解前にテスト観点を決定表で洗い出したいとき
- `tdd` のテストケースが属人化・場当たりになっているとき
- `review` で「組み合わせ漏れ」を指摘するとき
- `brainstorming` でエッジケースの抜けを防ぎたいとき

使わない判断: 原因が2つ以下で組み合わせが自明な場合は通常の境界値テストで十分。

## 追加リソース(必要なときだけ読む)
- **制約記号・決定表への変換(Step 3〜4)** → [references/constraints-and-decision-table.md](references/constraints-and-decision-table.md)
- **レビュー報告形式・運用ルール** → [references/review-report.md](references/review-report.md)

## 前提

- `docs/spec/<機能名>.md` が `draft` 以上（`approved` 前でも可だが、グラフ作成で仕様不備が見つかれば spec へフィードバックする）
- 対象機能の入出力が文章で定義されていること

## 手順

### Step 1: 原因と結果を抽出する

1. 仕様書・会話から「原因 C」(入力条件・状態) と「結果 E」(出力・動作・副作用) を列挙する。
2. 各原因・結果に ID を振る（例: C1「会員である」, E1「10%割引を適用」）。
3. 曖昧な表現（「適切に」「必要に応じて」）は原因・結果として分解できないため、spec へ質問として返す。

成果物: 原因一覧 / 結果一覧（テンプレート `doc-templates/cause-effect-graph-template.md` の §1-2）

### Step 2: 論理関係を記述しグラフ化する

1. 結果ごとに「どの原因の組み合わせで真になるか」を論理式で記述する。
   - `AND`, `OR`, `NOT`, `Identity` のみを使用する。
   - 中間ノードが必要なら導入する（例: `C1 AND C2 -> N1, N1 OR C3 -> E1`）。
2. グラフを描く（Mermaid または表形式）。テンプレート §3 に記入する。
3. ルール:
   - 1つの結果は1つの論理式で表現する。
   - 否定は `NOT` で明示し、裏条件を暗黙にしない。

### Step 3〜4: 制約と決定表

詳細は [constraints-and-decision-table.md](references/constraints-and-decision-table.md)。要約:
1. 制約(E/I/O/R/M)を付与し、矛盾があれば spec へ返す。
2. 決定表テンプレートへ展開し、制約違反列を除外・同一結果列を統合する。

### Step 5: テストケース化し後続へ引き渡す

1. 決定表の各列を1テストケースとする。列ごとに:
   - テスト名: 「<条件> のとき <結果>」（例: `会員かつクーポンありのとき10%割引が適用される`）
   - 入力値（原因の真偽に対応する具体値）
   - 期待値（結果の真偽に対応する出力）
2. `tasks` フェーズでは各列をタスクの受け入れ基準または `tdd` の RED ケースとして参照する。
3. 決定表のリンクを `docs/spec/<機能名>.md` の受け入れ基準および `docs/tasks/<機能名>/` の該当チケットに記載する。

## 成果物

- `docs/spec/<機能名>-cause-effect-graph.md` または `docs/design/<機能名>-cause-effect-graph.md`（テンプレート準拠）
- `docs/spec/<機能名>-decision-table.md` または `docs/design/<機能名>-decision-table.md`
- 上記から導出したテストケース一覧（tasks / tdd へ引き継ぎ）

レビュー時の報告形式・更新順は [review-report.md](references/review-report.md)。

## 関連

- `.agents/rules/testing-policy.md` — 組み合わせテストの正本
- `doc-templates/cause-effect-graph-template.md` / `doc-templates/decision-table-template.md`
- `skills/tdd` — 決定表の各列を RED ケースとして消化する
- `skills/brainstorming` — Step 1 の前段でエッジケースを洗い出す
- `phases/review` — レビュー観点「組み合わせ網羅性」で本成果物を参照する
