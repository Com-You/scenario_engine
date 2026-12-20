---
name: security-review
description: OWASP Top 10 準拠のチェックリストでコード・設計をセキュリティ監査する。Use before release or when reviewing changes to auth, authorization, input handling, or external integrations.
metadata:
  triggers:
    - セキュリティレビュー
    - セキュリティ監査
    - OWASP
    - SQLの安全性
    - 認可処理
---

# セキュリティレビュー(OWASP Top 10)

## 目的
認証・認可・外部入力・リリース前のコードを、OWASP Top 10 の観点で系統的に監査する。
常時ルールは .agents/rules/security.md。このスキルは深掘り監査用。

## 手順
1. `powershell -File tools/agent/review-security.ps1` を実行する。
2. `docs/.review-security.json` の `tier1` は原則そのまま指摘として転記する。ただし明らかな誤検知は `[異議:FP疑い]` を付記して報告する（盲信せず1行で理由を添える）。
3. `tier2_candidates` の各項目のみ、該当ファイルを開いて真偽と重大度を判定する。
4. 対象差分と呼び出し経路(エンドポイント → 処理 → データ層)を読み、下記チェックリストのうち手順1〜3で機械検出されていない項目(🤖の付いていない行)のみ目視確認する。
5. 結論(承認 / 修正後に承認 / 差し戻し)を報告

機械検出の範囲は `review-security.ps1`、常時ルールは `.agents/rules/security.md`。

> **対応言語**: Python / JS・TS / Go / .NET で機械検出。Go/.NET は Tier1（弱いハッシュ・デバッグ/CORS/依存）と Tier2（A01 認可漏れ・A03 SQLi 候補）まで。A09 は部分的。未対応言語・未導入ツールは 👀 目視または `[SKIP]`（誤検知しない）。**正本は `README.md`「対応言語・環境」**。設計経緯は `docs/design/multi-language-support.md`（phase2 は `docs/design/multi-language-support-phase2.md`）。

## チェックリスト

| 項目 | 確認内容 | 機械化 |
|---|---|---|
| A01 アクセス制御 | 認可漏れ、他人のリソースへの直接アクセス(IDOR)、権限昇格、管理機能の保護 | 🔍 Tier2(候補) `A01-auth-missing` |
| A02 暗号化の失敗 | 平文保存・平文通信、弱いハッシュ(MD5/SHA1)、秘密情報のハードコード | 🤖 Tier1(確定) `A02-secret`/`A02-weak-hash` |
| A03 インジェクション | SQL/OS/HTML/LDAP インジェクション。パラメータ化・エスケープの有無 | 🔍 Tier2(候補) `A03-sql-injection` |
| A04 設計上の欠陥 | 信頼境界の未定義、多段階処理の中間状態改ざん、レート制限の不在 | 👀 Tier3(目視) |
| A05 設定ミス | デバッグモード本番混入、デフォルト認証情報、CORS 全開放、不要なエンドポイント露出 | 🤖 Tier1(確定) `A05-debug-enabled`/`A05-cors-wildcard` |
| A06 脆弱な依存 | 既知 CVE のある古いライブラリ、非メンテのパッケージ | 🤖 Tier1(確定) `A06-*` (`npm audit`/`pip-audit`/`govulncheck`/`dotnet list package --vulnerable` の4監査。未導入は `[SKIP]`) |
| A07 認証の失敗 | 弱いパスワードポリシー、ブルートフォース対策なし、セッション固定・不適切な失効 | 👀 Tier3(目視) |
| A08 整合性の失敗 | 署名検証なしの更新/データ受信、危険なデシリアライズ | 👀 Tier3(目視) |
| A09 ログ・監視の不足 | 重要操作(ログイン、権限変更、決済等)の監査ログ不在、機密情報のログ混入 | 🔍 Tier2(候補) `A09-sensitive-log` / 👀 Tier3(ログ不在は目視) |
| A10 SSRF | ユーザー指定 URL の取得における内部ネットワークアクセス許可 | 👀 Tier3(目視) |

## 出力形式
```
- [重大] A03 インジェクション — src/repo.py:42: 文字列連結SQL。修正案: パラメータ化
- [警告] ...
### 結論: 承認 / 修正後に承認 / 差し戻し
```

重大 = 即悪用可能・データ漏洩につながるもの。

## 前提条件

- 要 `harness-review-security` パック（配布先 `tools/agent/review-security.ps1`、optional）。未導入時は詳細監査を手動で実施。
