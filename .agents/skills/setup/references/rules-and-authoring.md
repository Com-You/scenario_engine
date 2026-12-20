# ターン3: 技術スタック → rules 提案 → rule-authoring

1. 言語・FW・linter / formatter / 型・テストをヒアリング（未確定のみ）
2. **rules 提案表**を出す（採用分だけ計画に入れる）:

| rules カテゴリ | 推奨 | 条件例 |
|---|---|---|
| rules-core | 常時 | — |
| rules-python | スタックに Python | |
| rules-typescript | スタックに TypeScript | |
| rules-architecture | レイヤー境界がある中〜大規模 | |
| rules-api-contract | API / OpenAPI がある | |
| rules-unity | スタックに Unity / ゲーム開発 | |
| rules-doc-governance | ADR運用が必要 | |
| rules-library-api (+rules-python の library-api-python) | ライブラリを開発・公開する | |

3. **元ネタの無い言語**（例: Go）:
   - 「プロジェクト用に **rule-authoring** で最小ルールを作りますか？（推奨 Yes）」
   - **Yes** → rule-authoring 手順（インタビュー → プロジェクトの `.agents/rules/<lang>.md` → AGENTS 詳細ルールに追記）。セットアップ中は **ライブラリ元ネタへは追加しない**（還流は後で sync-library）
   - **No** → 言語ルールなし（rules-core のみ）。後から追加可と伝える
