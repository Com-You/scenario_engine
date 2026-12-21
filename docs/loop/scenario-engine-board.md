---
goal: scenario-engine
level: L4
frozen: true
separated_review: true
created: 2026-12-19
---

# Persona Board: scenario-engine

外部で書いた大筋シナリオと動的シミュレーションを交互に進め、条件で特別シーン・エンディングへ分岐させるストーリービート層を、証拠必須のペルソナ審査つきで自律開発する。

> **凍結記録**: 2026-12-19、ユーザー指示「L4ループで各工程でペルソナレビューの追加をもって自律開発」により凍結。凍結・解除の最終権限は人間にある。
> **分離**: `separated_review: true`（サブエージェント分離で審査）。審査方式は各判定に「分離:可・サブエージェント審査」と併記する。
> **証拠必須**: 各承認に verify パスまたは `ファイル:行` + 要約。根拠なき OK は無効。

## 人間必須（ボード外）

- `allow_*` の変更、依存追加、commit/push、破壊的 git
- loop-spec のゴール変更・再凍結

## 依頼者ペルソナ（拒否権）

- 氏名: 小村悠人（ユーザー本人の代理）
- 背景: シナリオ生成基盤の作者。ゲーム非依存のコアと「大筋＋動的日常」のサイクルを求めている。
- 成功指標: 外部の大筋シナリオを差し込める / 条件で特別シーンとエンディングに分岐する / LLM に数値を決めさせない / 任意のゲームへ展開できる
- 優先順位: 1. 正しさ・決定性 2. 汎用性 3. 速度
- 承認する条件: 契約と受け入れ基準があり、証拠つきで満たされている
- 即却下する条件: コアへのゲーム固有語彙の混入 / LLM が数値を決める / 証拠なしの承認

## スペシャリスト群

### アーキテクト（spec・design 審査）

- 観点: 層境界、拡張性、既存構成との整合、決定性
- 承認する条件: 境界と契約が明文化され、M1-core と矛盾しない
- 即却下する条件: pool/selection への逆依存、条件 DSL の重複実装

### QAリード（spec・受け入れ基準・テスト審査）

- 観点: 測定可能性、境界値、偽の緑
- 承認する条件: AC が exit code や具体的な値で表明できる
- 即却下する条件: 恒真の AC、境界なし、否定表明のみ

### セキュリティエンジニア（全成果物審査）

- 観点: 外部 JSON の検証、パス、秘密情報、プロンプト注入
- 承認する条件: 外部入力が境界で検証される
- 即却下する条件: 未検証の外部入力、秘密の出力

## 審査ルール

- 各ゲートで全ペルソナが review 形式（[重大]/[警告]/[提案]）で指摘を出す
- [重大] がゼロになり全員が承認したときだけ `approved`
- 各承認に証拠（verify パス or ファイル:行 + 要約）を判定ログへ
- 判定ログには審査方式を併記する
- 依頼者ペルソナの [重大] 指摘は覆せない（拒否権）
- 同一 [重大] が3周解決しない場合は停止して人間へ

## 判定ログ

| 日時 | ゲート | ペルソナ | 判定 | 証拠 | 要約 |
|---|---|---|---|---|---|
| 2026-12-19 | spec: story-layer R1 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [警告]4: participants解決・多重ending・フラグtypo・判定順序 |
| 2026-12-19 | spec: story-layer R1 | アーキテクト | 差し戻し | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]3: 終端/1tick1件・StoryStateのsnapshot・DSL再利用契約 |
| 2026-12-19 | spec: story-layer R1 | QAリード | 差し戻し | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]3: AC-12中断・AC-13期待値・AC-10決定性 |
| 2026-12-19 | spec: story-layer R1 | セキュリティ | 差し戻し | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]2: 入力境界の上限・参照整合/値域 |
| 2026-12-19 | spec: story-layer R2 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]0。[警告]: cooldown式/永続化、a参照、フラグtypo |
| 2026-12-19 | spec: story-layer R2 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]0。[警告]: cooldown式/最終発火tick、fire契約、a参照 |
| 2026-12-19 | spec: story-layer R2 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]0。[警告]: cooldown期待値の不整合、last_fired 欠落、境界表明 |
| 2026-12-19 | spec: story-layer R2 | セキュリティ | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]0。[警告]: last_fired、例外包み、秘密方針、eval/exec |
| 2026-12-19 | spec: story-layer R3 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | [重大]/[警告] なし。[提案]2 は design へ |
| 2026-12-19 | spec: story-layer R3 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | fire 署名・StoryState 復元 API を design で確定 |
| 2026-12-19 | spec: story-layer R3 | QAリード | 承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | initial/external flags の運用を design で確定 |
| 2026-12-19 | spec: story-layer R3 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / docs/spec/story-layer.md | 残る [提案] は U-017/U-020 へ |
| 2026-12-19 | design: story-layer R1 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]0。[警告]: 可変コレクション露出・デモ実体・participants検証・clears制約 |
| 2026-12-19 | design: story-layer R1 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]1: pool.conditions の配置矛盾。[警告]: 不変性・復元検証・ID軸検証・used・キャッシュ |
| 2026-12-19 | design: story-layer R1 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]0。[警告]: AC-06表明・effects記録・デモ・復元整合 |
| 2026-12-19 | design: story-layer R1 | セキュリティ | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]0。[警告]: restore権限迂回・last_fired不変性 |
| 2026-12-19 | design: story-layer R2 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]/[警告] なし。[提案]4 |
| 2026-12-19 | design: story-layer R2 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]0。[警告]4 は実装時反映 |
| 2026-12-19 | design: story-layer R2 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [警告]1: AC-13 の exit code 表明。[提案]5 |
| 2026-12-19 | design: story-layer R2 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [重大]0。[警告] 全解消。残りは [提案] |
| 2026-12-19 | design: story-layer R3(再確認) | QAリード | 承認 | 分離:可・サブエージェント審査 / docs/design/story-layer.md | [警告]/[提案] 全解消。残りは [提案]2 |
| 2026-12-19 | tasks: story-layer R1 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | [重大]1: 004→005 依存。他 [警告]2 |
| 2026-12-19 | tasks: story-layer R1 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | [重大]1: 004→005 依存。他 [警告]3 |
| 2026-12-19 | tasks: story-layer R1 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | [警告]4: 依存循環・単体判定・独立粒度・契約更新 |
| 2026-12-19 | tasks: story-layer R1 | セキュリティ | 条件付き承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | [警告]4: 復元異常系・ID軸・eval/exec・依存 |
| 2026-12-19 | tasks: story-layer R2 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | [重大]0。[警告]1(AC-13期待値)は design で固定 |
| 2026-12-19 | tasks: story-layer R2 | QAリード | 承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | 全 [警告]/[提案] 解消 |
| 2026-12-19 | tasks: story-layer R2 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | 残りは [提案]5 |
| 2026-12-19 | tasks: story-layer R2 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / docs/tasks/story-layer/ | [重大]2: smoke の allowed・不変条件の両方向。修正後に再確認 |
| 2026-12-19 | 実装ゲート | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 285 passed・arch exit 0 | [警告]全解消。[提案]2 |
| 2026-12-19 | 実装ゲート | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 285 passed・arch exit 0 | [警告]全解消。[提案]2 |
| 2026-12-19 | 実装ゲート | QAリード | 承認 | 分離:可・サブエージェント審査 / test_story 77 passed | [警告]全解消。[提案]2 |
| 2026-12-19 | 実装ゲート | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 285 passed | [警告]全解消。[提案]3 |
| 2026-12-19 | hardening ゲート | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 300 passed・arch exit 0 | [重大]/[警告]/[提案] なし |
| 2026-12-19 | hardening ゲート | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 300 passed・arch exit 0 | [重大]/[警告]/[提案] なし |
| 2026-12-19 | hardening ゲート | QAリード | 承認 | 分離:可・サブエージェント審査 / test 96 passed | [提案]1（ネストは規約上の読み取り専用） |
| 2026-12-19 | hardening ゲート | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 300 passed | [提案]2（重複CL・length 0 の表明） |
| 2026-12-19 | spec: pool-integration R1 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/pool-integration.md | [重大]2: ペア一致・Episode 写像 |
| 2026-12-19 | spec: pool-integration R1 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / docs/spec/pool-integration.md | [重大]1: 解決優先順位と pending |
| 2026-12-19 | spec: pool-integration R1 | QAリード | 差し戻し | 分離:可・サブエージェント審査 / docs/spec/pool-integration.md | [重大]1: AC-19 が恒真になり得る |
| 2026-12-19 | spec: pool-integration R1 | セキュリティ | 差し戻し | 分離:可・サブエージェント審査 / docs/spec/pool-integration.md | [重大]2: 状態復元の検証・effects の適用前検証 |
| 2026-12-19 | design: pool-integration R1 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]1: 適用単位の不一致 |
| 2026-12-19 | design: pool-integration R1 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]0。[警告]: allowed[]・dropped・id一意 等 |
| 2026-12-19 | design: pool-integration R1 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]0。[警告]: pending 上限・dropped 所有 |
| 2026-12-19 | design: pool-integration R1 | セキュリティ | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]0。[警告]: pending モデル・restore 等 |
| 2026-12-19 | design: pool-integration R2 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [警告]: iff 文書残差・spec status。修正済み |
| 2026-12-19 | design: pool-integration R2 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]0。[警告]は実装タスクで閉じる |
| 2026-12-19 | design: pool-integration R2 | QAリード | 承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]/[警告]なし。[提案]3 |
| 2026-12-19 | design: pool-integration R2 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / docs/design/pool-integration.md | [重大]なし。[提案]2 |
| 2026-12-19 | 実装ゲート: pool-integration | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 445 passed | [重大]/[警告]/[提案] なし |
| 2026-12-19 | 実装ゲート: pool-integration | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 445 passed・arch exit 0 | [重大]/[警告]/[提案] なし |
| 2026-12-19 | 実装ゲート: pool-integration | QAリード | 承認 | 分離:可・サブエージェント審査 / test_pool_integration 73 passed | [重大]/[警告] なし |
| 2026-12-19 | 実装ゲート: pool-integration | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 445 passed | [重大]/[警告] なし |
| 2026-12-19 | spec: generation-pipeline R1 | ボード | 差し戻し/条件付き | 分離:可・サブエージェント審査 / docs/spec/generation-pipeline.md | 依頼者=条件付き、アーキテクト=条件付き（[重大]層依存）、QA=条件付き、セキュリティ=差し戻し（[重大]注入境界） |
| 2026-12-19 | spec: generation-pipeline R2 | ボード | 条件付き | 分離:可・サブエージェント審査 / docs/spec/generation-pipeline.md | 依頼者=条件付き、アーキテクト=条件付き（[重大]列挙爆発）、QA=条件付き、セキュリティ=承認 |
| 2026-12-19 | spec: generation-pipeline R3 | ボード | 条件付き | 分離:可・サブエージェント審査 / docs/spec/generation-pipeline.md | 依頼者=承認、アーキテクト=条件付き（[重大]TemplateGenerator矛盾）、QA=条件付き、セキュリティ=条件付き |
| 2026-12-19 | spec: generation-pipeline R4 | ボード | 承認 | 分離:可・サブエージェント審査 / docs/spec/generation-pipeline.md | アーキテクト=承認、QA=承認、セキュリティ=承認（依頼者は R3 で承認済み） |
| 2026-12-20 | 実装ゲート: generation-pipeline R1 | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / verify 830 passed・tests 272 passed | [重大]0。[警告]1: 意味チェック用プロンプトの24KiB上限・1500字切り詰め未適用 |
| 2026-12-20 | 実装ゲート: generation-pipeline R1 | アーキテクト | 条件付き承認 | 分離:可・サブエージェント審査 / verify 830 passed・arch exit 0 | [重大]0。[警告]2: 意味チェックプロンプト境界・設計のモジュール依存図/CLI節の実装不一致 |
| 2026-12-20 | 実装ゲート: generation-pipeline R1 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / tests/test_generation.py 258 passed | [重大]0。[警告]3: timeout分類がメッセージ依存／契約メモ未保存・spec記述揺れ(a..b等)／unknown_axis・unknown_placeの到達不能分岐 |
| 2026-12-20 | 実装ゲート: generation-pipeline R1 | セキュリティ | 条件付き承認 | 分離:可・サブエージェント審査 / verify 830 passed・sentinel非漏洩確認 | [重大]0。[警告]2: chunk内容ドリフト未検出／CandidateErrorの生値エコー |
| 2026-12-20 | 実装ゲート: generation-pipeline R2 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 841 passed・tests 283 passed | [重大]/[警告]なし。R1警告（意味チェック境界）解消を実読・再実測 |
| 2026-12-20 | 実装ゲート: generation-pipeline R2 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 841 passed・arch exit 0 | [重大]/[警告]なし。R1警告（意味チェック境界・依存図/CLI節）解消確認 |
| 2026-12-20 | 実装ゲート: generation-pipeline R2 | QAリード | 承認 | 分離:可・サブエージェント審査 / test_generation 269 + smoke 14 = 283 passed | [重大]/[警告]なし。R1警告3件（timeout結線・契約同期・防御分岐）解消確認 |
| 2026-12-20 | 実装ゲート: generation-pipeline R2 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 841 passed・独立プローブで改竄検出確認 | [重大]/[警告]なし。R1警告2件（chunk内容ドリフト・生値エコー）解消確認 |
| 2026-12-20 | 実装ゲート: generation-hardening R1 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 859 passed・tests 301 passed | [重大]/[警告]なし。Retro残余改善の網羅と価値非回帰を確認 |
| 2026-12-20 | 実装ゲート: generation-hardening R1 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 859 passed・arch exit 0 | [重大]/[警告]なし。DAG不変・run_cli後始末・atomic書込・後方互換・docs一致を確認 |
| 2026-12-20 | 実装ゲート: generation-hardening R1 | QAリード | 承認 | 分離:可・サブエージェント審査 / test_generation 287 + smoke 14 = 301 passed | [重大]/[警告]なし。追加18ケースの検知力・既存表明維持を確認 |
| 2026-12-20 | 実装ゲート: generation-hardening R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 859 passed・独立プローブで境界再実測 | [重大]/[警告]なし。env許可リスト・stdout有界捕捉・一時ファイル安全書込を確認 |
| 2026-12-20 | 実装ゲート: part1-sample-game R1 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 895 passed・単一HTML実ブラウザ確認 | [重大]/[警告]なし。scenario-engine 1部データの単一HTMLサンプル作為のゴールと価値を確認 |
| 2026-12-20 | 実装ゲート: part1-sample-game R1 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 895 passed・arch exit 0 | [重大]/[警告]なし。export→engine/UI→単一HTMLの一方向依存・決定性・再現性を確認 |
| 2026-12-20 | 実装ゲート: part1-sample-game R1 | QAリード | 条件付き承認 | 分離:可・サブエージェント審査 / pytest 36 + node 49 passed | [重大]0。[警告]1: a_role/b_role の向き選択テスト未表明 → 追加5テスト後にR2承認（54 passed） |
| 2026-12-20 | 実装ゲート: part1-sample-game R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 895 passed・dist外部通信なし実測 | [重大]/[警告]なし。境界検証・インライン化安全性・textContent 描画・秘密なしを確認 |
| 2026-12-20 | 実装ゲート: part1-sample-game R2 | QAリード | 承認 | 分離:可・サブエージェント審査 / node 54 passed・pytest 36 passed | [重大]/[警告]なし。R1警告（aRole/bRole向き選択・fresh窓・c必須判定）解消確認 |
| 2026-12-20 | 実装ゲート: sample-game-hardening R1 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 899 passed・実ブラウザ再確認 | [重大]/[警告]なし。Retro残余改善（定数一本化・層・境界・静的監査）の完遂と価値非回帰を確認 |
| 2026-12-20 | 実装ゲート: sample-game-hardening R1 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 899 passed・arch exit 0 | [重大]/[警告]なし。層宣言8エッジ・allowed増加なし・RULES単一正本・境界契約を確認 |
| 2026-12-20 | 実装ゲート: sample-game-hardening R1 | QAリード | 承認 | 分離:可・サブエージェント審査 / node 61 pass・pytest 40 passed | [重大]/[警告]なし。RULES挙動一致・境界正負対照・ラッパ非握り潰しを再実行で確認 |
| 2026-12-20 | 実装ゲート: sample-game-hardening R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 899 passed・distプローブ外部参照0 | [重大]/[警告]なし。外部参照検出・story境界・層宣言・RULES無害性を確認 |
| 2026-12-20 | 実装ゲート: residual-hardening R1 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 903 passed・tests 331 passed | [重大]/[警告]なし。残余提案の完遂と人間ゲート項目の除外理由を確認 |
| 2026-12-20 | 実装ゲート: residual-hardening R1 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 903 passed・arch exit 0 | [重大]/[警告]なし。後始末・例外優先順・env契約・サイズ先判定を確認 |
| 2026-12-20 | 実装ゲート: residual-hardening R1 | QAリード | 承認 | 分離:可・サブエージェント審査 / 対象6テスト再実行 6 passed・全903 passed | [重大]/[警告]なし。追加6テストが修正前実装で赤になることを確認 |
| 2026-12-20 | 実装ゲート: residual-hardening R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 903 passed・独立プローブ再確認 | [重大]/[警告]なし。有界待機・env許可リスト・story境界を確認 |
| 2026-12-20 | 設計ゲート: part1-product R1〜R4 | ボード | 承認 | 分離:可・サブエージェント審査 / docs/spec/part1-product.md・docs/design/part1-product.md | 依頼者・セキュリティはR2、アーキテクト・QAはR3/R4の指摘修正後に全員承認 |
| 2026-12-20 | 実装ゲート: part1-product R1〜R3 | 依頼者 | 承認（R2） | 分離:可・サブエージェント審査 / verify passed・ブラウザ証跡拡張・README更新 | R1警告（ブラウザ証跡・README）を修正後に承認 |
| 2026-12-20 | 実装ゲート: part1-product R1〜R3 | アーキテクト | 承認（R3） | 分離:可・サブエージェント審査 / verify passed・arch exit 0 | R1/R2警告（dist陳腐化・mergeMeta既知ID）を修正後に承認 |
| 2026-12-20 | 実装ゲート: part1-product R1〜R3 | QAリード | 承認（R2） | 分離:可・サブエージェント審査 / node 113 pass・pytest 63 passed | R1重大（公開APIでない到達可能性レシピ・bad系生産経路なし）を修正後に承認 |
| 2026-12-20 | 実装ゲート: part1-product R1〜R3 | セキュリティ | 承認（R2） | 分離:可・サブエージェント審査 / dist外部参照/eval 0・save上限確認 | R1警告（保存時128KiB検査）を修正後に承認 |
| 2026-12-21 | 実装ゲート: watch-mode＋ending-composition R1〜R2 | 依頼者 | 承認（R2） | 分離:可・サブエージェント審査 / ブラウザ4操作実測・スクリーンショット | ウォッチの pause/resume/speed/exit を実測。周回はヘッドレス証跡で補完 |
| 2026-12-21 | 実装ゲート: watch-mode＋ending-composition R1〜R2 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify passed・arch exit 0 | 合成の決定性・タイマー後始末・責務分離を確認 |
| 2026-12-21 | 実装ゲート: watch-mode＋ending-composition R1〜R2 | QAリード | 承認（R2） | 分離:可・サブエージェント審査 / node 127 pass | R1警告（ウォッチ静的監査）を dom_wiring 17件への拡張後に解消 |
| 2026-12-21 | 実装ゲート: watch-mode＋ending-composition R1〜R2 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / dist外部通信/eval 0 | タイマー後始末・決定性・秘密なしを確認 |
| 2026-12-21 | 実装ゲート: parameterization＋npc-autonomy R1〜R2 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 932 passed・既定不変を確認 | [重大]/[警告]なし。複数箇所のパラメータ化と NPC 全員の能動的行動を確認 |
| 2026-12-21 | 実装ゲート: parameterization＋npc-autonomy R1〜R2 | アーキテクト | 承認（R2） | 分離:可・サブエージェント審査 / verify 932 passed・arch exit 0 | R1重大（旧 v3 セーブ失効）を移行実装後に解消確認。design 同期済み |
| 2026-12-21 | 実装ゲート: parameterization＋npc-autonomy R1〜R2 | QAリード | 承認 | 分離:可・サブエージェント審査 / node 135 pass・pytest 329 passed | [重大]/[警告]なし。境界・golden・22/22到達を確認 |
| 2026-12-21 | 実装ゲート: parameterization＋npc-autonomy R1〜R2 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / dist外部通信/eval 0・intents検証確認 | [重大]/[警告]なし。外部入力検証・textContent・秘密なしを確認 |
| 2026-12-21 | 実装ゲート: llm-everywhere R1〜R2 | 依頼者 | 承認（R2） | 分離:可・サブエージェント審査 / verify passed・文書同期確認 | R1警告（正本未同期）を docs 同期後に解消 |
| 2026-12-21 | 実装ゲート: llm-everywhere R1〜R2 | アーキテクト | 承認（R2） | 分離:可・サブエージェント審査 / distバイト一致・arch exit 0 | R1警告（同一tick再送・UI検証不一致）を修正後に解消 |
| 2026-12-21 | 実装ゲート: llm-everywhere R1〜R2 | QAリード | 承認（R2） | 分離:可・サブエージェント審査 / node 142 pass | R1警告（CSP loopback未表明）を dom_wiring 19件への拡張で解消 |
| 2026-12-21 | 実装ゲート: llm-everywhere R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / dist loopbackのみ・eval 0・キー非漏洩 | [重大]/[警告]なし。外部意図の二重検証・CSP・資源上限を確認 |
| 2026-12-20 | 設計ゲート: part1-sample-game-rework R4 | ボード | 承認 | 分離:可・サブエージェント審査 / docs/spec/part1-sample-game.md・docs/design/part1-sample-game.md | 依頼者R2・セキュリティR2・アーキテクトR4・QAR4で全員承認（tick終端・試合式・決断観測値・強制終了・スキーマを順次確定） |
| 2026-12-20 | 実装ゲート: part1-sample-game-rework R1 | 依頼者 | 承認（R2） | 分離:可・サブエージェント審査 / verify 910 passed | R1 [重大] は並行セッション分の独立コミット `cab6877` 採用で解消（ユーザー判断）。他 [重大]/[警告] なし |
| 2026-12-20 | 実装ゲート: part1-sample-game-rework R1 | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify 910 passed・arch exit 0 | [重大]/[警告]なし。契約整合・層境界・export安全性・決定性を確認 |
| 2026-12-20 | 実装ゲート: part1-sample-game-rework R1 | QAリード | 承認（R2） | 分離:可・サブエージェント審査 / node 81 pass・pytest 49 passed | R1 [警告]（dom_wiring の v2 監査）は 6→13 テスト拡張後に解消確認 |
| 2026-12-20 | 実装ゲート: part1-sample-game-rework R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 910 passed・dist 外部通信/eval 0 | [重大]/[警告]なし。セーブ/コレクション検証・インライン化・DOM描画・音声を確認 |
| 2026-12-20 | 実装ゲート: sample-game-review-fixes R1 | 依頼者 | 承認 | 分離:可・サブエージェント審査 / verify 910 passed・基盤と data の差分ゼロ | [重大]/[警告]なし。6視点レビュー指摘の修正と価値の非回帰を確認 |
| 2026-12-20 | 実装ゲート: sample-game-review-fixes R1 | アーキテクト | 承認（R2） | 分離:可・サブエージェント審査 / verify 910 passed・arch exit 0 | R1 [警告]（main.js の 1600 複製）を修正後に解消確認。他 [重大]/[警告] なし |
| 2026-12-20 | 実装ゲート: sample-game-review-fixes R1 | QAリード | 承認（R2） | 分離:可・サブエージェント審査 / node 92 pass・pytest 49 passed | R1 [警告]（T8 の pass 件数下限）を追加後に解消確認 |
| 2026-12-20 | 実装ゲート: sample-game-review-fixes R1 | セキュリティ | 承認 | 分離:可・サブエージェント審査 / verify 910 passed・dist 外部参照/eval 0 | [重大]/[警告]なし。コレクション/セーブ上限・退避・インライン化・CSP を確認 |
| 2026-12-21 | 実装ゲート: return-deadline | 依頼者 | 条件付き承認 | 分離:可・サブエージェント審査 / Node 33・content 10・dom_wiring 10、ブラウザ主要導線 | [警告]1: 実ブラウザのエンディング画面表示の証跡が不足（ヘッドレス煙テストとエンジンテストで補完） |
| 2026-12-21 | 実装ゲート: return-deadline | アーキテクト | 承認 | 分離:可・サブエージェント審査 / verify passed・arch exit 0 | R1警告（周回メタの同期）を UI 修正後に解消 |
| 2026-12-21 | 実装ゲート: return-deadline | QAリード | 承認 | 分離:可・サブエージェント審査 / Node 33/10/10・pytest 4 | R1警告（requires の参照実在テスト）を追加表明 |
| 2026-12-21 | 実装ゲート: return-deadline | セキュリティ | 承認 | 分離:可・サブエージェント審査 / dist 外部参照/eval 0・セーブ検証確認 | [重大]/[警告]なし |
| 2026-12-21 | 実装ゲート: horror-trilogy | 依頼者 | 承認（R2） | 分離:可・サブエージェント審査 / 4作品開始・言語切替を実ブラウザ確認 | R1警告（証跡の範囲）を追加確認で解消 |
| 2026-12-21 | 実装ゲート: horror-trilogy | アーキテクト | 承認（R2） | 分離:可・サブエージェント審査 / dist バイト一致・ctx 呼び出し確認 | R1重大（content 駆動 API の ctx 未渡し）を修正後に解消 |
| 2026-12-21 | 実装ゲート: horror-trilogy | QAリード | 承認（R2） | 分離:可・サブエージェント審査 / Node 69 pass・pytest 4 | R1警告（新3作品の END 解決表明）を endingRules＋テストで解消 |
| 2026-12-21 | 実装ゲート: horror-trilogy | セキュリティ | 承認 | 分離:可・サブエージェント審査 / dist 外部参照/eval 0・作品別保存検証確認 | [重大]/[警告]なし |
