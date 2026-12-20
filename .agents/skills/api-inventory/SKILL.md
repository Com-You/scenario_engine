---
name: api-inventory
description: 既存コードを調査し、APIエンドポイント一覧(APIインベントリ)の初版をmarkdownで生成する。Use when investigating an existing codebase to produce an API listing document.
metadata:
  triggers:
    - API一覧
    - APIインベントリ
---

# API インベントリ作成

## 目的
既存コードを調査して「どんな API があるか」の一覧表を作る。**生成物は初版**であり、以降は設計書・コード変更に合わせて更新する。

## 対応フレームワーク

`scripts/build-api-inventory.ps1`（skill root 相対。旧パス `tools/agent/build-api-inventory.ps1` は互換維持・次 major 版で削除予定。版番号は release 時に確定）（`RouteScanner.psm1`）の機械抽出対象:
- Python: Flask / Django
- Node.js: Express
- Go: `net/http` / `gin`
- .NET: ASP.NET Core 属性ベース（`[HttpGet]` / `[Route]` + `[Authorize]` / `[AllowAnonymous]` 継承）

対応外（Go echo/chi、.NET Minimal API、Python FastAPI、Java Spring 等）と未対応言語は未抽出のため手順2で目視補完。詳細は `README.md`「対応言語・環境」。

## 手順
1. `powershell -File scripts/build-api-inventory.ps1` を実行し、メソッド/パス/認証列が埋まったテーブルを得る（skill root 相対。旧パス `tools/agent/build-api-inventory.ps1` は互換維持）。OpenAPI 仕様（swagger.json 等）があれば**そちらを正として優先**する旨がスクリプトから通知される。
2. 上記の対応外 FW・未対応言語のルートを目視で追記する。
3. 各エンドポイントについて記録:
   - メソッド / パス
   - 概要(コードとコメントから推測。推測には「(仮)」を付ける)
   - リクエスト(パス/クエリ/ボディ)
   - レスポンス(ステータスと型の目安)
   - 認証要否(ミドルウェア・デコレータから判定)
4. `docs/api-inventory.md` に以下の形式で出力:

```
| メソッド | パス | 概要 | リクエスト | レスポンス | 認証 |
|---|---|---|---|---|---|
| GET | /api/users | (仮)一覧取得 | page:number | User[] | 要 |
```

5. 不明点・未確認箇所を文末にまとめて列挙する。
6. 可能なら暫定一覧を `docs/openapi.yaml` へ移行する(`.agents/rules/api-contract.md`)。移行後は `tools/agent/review-contract.ps1` / `review-all.ps1` が定義↔フロント呼び出しの乖離を機械検出する。

## 前提条件

- 要 `harness-review-contract` パック（配布先 `tools/agent/review-contract.ps1`、optional）。未導入時は契約乖離の機械検出なし（目視で補完）。
- 要 `harness-content-build-api-inventory` パック（配布先 `tools/agent/build-api-inventory.ps1`）。未導入時は配布漏れ（init-project で再配布）。
