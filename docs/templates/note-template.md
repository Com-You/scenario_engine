---
date: YYYY-MM-DD
topic: <短いトピック名>
tags: []
context_tags:
  domain: ""
  phase: ""
  tech: []
  trigger: []
status: draft / confirmed
freshness: dated / evergreen
review-by: YYYY-MM-DD
confidence: 0.0-1.0
reflux_gates:
  reusability: false
  env_independence: false
  novelty: false
  harmless: false
  target_category: ""
source: ""
---

# <トピック名>

<!-- 地図JA注記: scan の extract_md_lead はこの見出し直下の最初の段落を取得します。新規作成時は <...> を日本語1〜2文で記入してください。段落自体を空欄にした場合は scan で unknown 扱い（日本語率の分母から除外）になります。 -->

> 鮮度属性: `dated`（既定。版依存・解決済み前提。`review-by` は原則6か月後）/
> `evergreen`（原理・落とし穴・判断根拠。理由1行を結論節に書く）。
> `dated` の期限到来品は `check-doc-cleanup` の見直し候補になる（削除は人手判断）。
> 無属性の既存 notes は検査対象外。

# <トピック名>

> ユーザーとの質疑で確定した技術知見の記録。
> 「他プロジェクトでも通用する」内容はライブラリ還流候補節に書き、
> `import-knowledge/` へ書き出してから library-incorporate で本配属する。
>
> **禁止**: E2E / verify / テストの生ログ・PASS/FAIL 表・一時パス付き実行レポートをここに置かない。
> 検証証跡はタスクのメモ・スクリプト出力 JSON・CI ログへ。notes にはそこから得た**気づき・落とし穴・方針**だけを書く。
>
> **匿名化**: 顧客名・社内コードネーム・個人メール・実作品タイトル・製品 Path・テナント実名・ローカル実パスは書かない。
> 必要なら `{案件}` / `{作品名}` / `example.com` 等のプレースホルダにする（詳細は skills/knowledge）。

## metacognition（判断の思考プロセス）

### framing
- problem: 
- constraints: 
- scope: 

### alternatives_considered
- option: 
  pros: 
  cons: 
  rejected: 
  rejection_reason: 

### tradeoffs
- dimension: 
  choice: 
  rationale: 

### failure_patterns
- pattern: 
  symptom: 
  root_cause: 
  prevention: 

### applicability_conditions
when_to_use: 
when_not_to_use: 

### confidence_basis
- 
- 

## question_background
何を確認したのか、なぜ必要だったのか(1〜3行)。

## conclusion
- 採用した方針・得られた答えを箇条書きで。あいまいさを残さない。

## rationale
- 検討した選択肢と却下理由
- 実測値・ベンチマーク・公式ドキュメントの参照先があれば記す(数値の要約は可。生ログの全文貼付は不可)

## impact_reflection
- [ ] コード / 設定への反映: (該当箇所。無ければ「なし」)
- [ ] ADR 昇格: 後から参照される重大な設計判断なら `docs/templates/adr-template.md` で `docs/decisions/` へ

## reflux_candidate（ライブラリ還流候補）
- 他プロジェクトでも通用する教訓: (無ければ「なし」。還流時は manifest + check-import-batch)