---
trigger: model_decision
description: "モジュール境界・依存方向・レイヤ構成を設計または変更するときに適用。"
---

# アーキテクチャ境界ルール(常時適用)

## 目的

レイヤー間の依存方向を宣言し、`review-architecture.ps1` が機械的に違反を検出できるようにする。境界が文章だけに留まるとLLMの解釈がブレるため、宣言を `docs/architecture-rules.json` に集約する。

## レイヤー命名の例

一般的な4層(プロジェクトにより呼称は異なる):

| レイヤー | 役割 | 依存してよい相手 |
|---|---|---|
| `domain` | 純粋な業務ルール・エンティティ | なし(最下層) |
| `application` | ユースケース・サービス | `domain` |
| `infrastructure` | DB・外部API・フレームワーク実装 | `domain`, `application` |
| `presentation` | UI・Controller・APIハンドラ | `domain`, `application`, `infrastructure` |

許可される依存は**上位→下位のみ**。下位から上位への逆方向(`domain` → `application` 等)は禁止。`infrastructure` が `domain` の抽象に依存するのは許容するが、逆は不可とするのが原則(DIP)。

> **プロジェクト固有の構成は `docs/architecture-rules.json` で宣言する。** ライブラリ側は汎用ルールを決め打ちしない。未宣言の場合は `review-architecture.ps1` は `[SKIP]` として扱い、LLMの目視に委ねる。

## 宣言ファイル

- 配置: プロジェクト側 `docs/architecture-rules.json`
- 雛形: `library/doc-templates/architecture-rules-template.json` をコピーして編集する
- 形式: 以下のいずれか(複数併記可):
  - `dependency-cruiser` 形式(JS/TS): `forbidden` 配列で `from`/`to` を指定
  - `import-linter` 形式(Python): `importlinter` の `contracts` 配列
  - `dotnet` 形式(C#): `forbidden` 配列(path/namespace 文字列の from→to)。一次検出は `.cs` の `using`/参照 grep。`archUnit: true` は ArchUnitNET 経路の通知のみ(フル NuGet scaffold は将来)
  - `go` 形式: `forbidden` 配列(パッケージ path の from→to)を `.go` import grep。任意で `archLintFile` または `components`/`deps` + 導入済み `go-arch-lint`

詳細は雛形のコメントを参照。`review-architecture.ps1` は存在する形式を自動判定して実行し、未導入ツールは `[SKIP]` とする。方針の経緯は ADR-005(`docs/adr/005-architecture-dotnet-go-tooling.md`)。

## 例外(`allowed`) — 一度宣言したら再通知しない

実務では意図的な例外が必ず出る。例外を毎回 Tier1 として再掲するのはノイズなので、**`allowed` に載せた依存は検出結果から抑止する**。

- 置き場所: ルートの `allowed` 配列、または各言語セクション内の `allowed`(どちらも有効)
- **`reason` は必須**。理由が空のエントリは無効(抑止しない)
- 任意フィールド: `id` / `from` / `to` / `file`(指定した項目がすべて一致したときだけ抑止)
- マッチした指摘は Tier1/Tier2 に出さない。件数だけ `[info] Suppressed N ...` と meta.`allowed_suppressed_count` に残る
- 例外をやめるときは `allowed` から削除する(削除後は通常どおり検出される)

例:

```json
"allowed": [
  {
    "id": "domain-clock-port",
    "from": "src/domain",
    "to": "src/infrastructure/clock",
    "file": "src/domain/time.ts",
    "reason": "ADR-00x: clock port のみ移行期間中に許可"
  }
]
```

## 運用

- 新規レイヤー追加時は `docs/architecture-rules.json` と本ルールの対応表を同時に更新する。
- 違反検出時は `review-architecture.ps1` が Tier1(`ARCH-layer-violation`)として報告する。
- 設計意図の例外と判断したら、その場で `allowed` に追記して再実行する。以降は同じ例外で騒がない。
- LLMは未登録の候補だけをレビュー対象にし、`allowed` 済みを再質問しない。

<!-- 出典: ローカルツール基盤還流 (2026-10-08) -->
## グラフ・接続データにおける WIP 許容とタイポ検出の境界設計

シナリオ分岐、ワークフロー、ステートマシン等の接続構造を持つシステムで、「作成中の未執筆/未作成ノード」を許容したい場合、全欠落ノードを一律許容（警告扱い）にすると、IDの打ち間違い（タイポによるリンク切れ）が一切検出できなくなる。

- **境界原則**:
  1. **明示的宣言の要求**: 接続先ノードが未作成であることを許容するのは、`wip: true` や `{ pending: "理由" }` のような**明示的な宣言がある場合のみ**とする。
  2. **無宣言の不実在参照はエラー**: 明示宣言のないリンク切れは「タイポエラー」として厳格に弾く。
  3. この二段構えによって「開発中の柔軟性」と「タイポ混入の早期検知力」を両立させる。

<!-- 出典: ストーリー制作基盤・ハーネス還流 (2026-10-12) -->
## ローカル開発サーバー・CLI における Ancestor Traversal ルート解決原則

- monorepo や複数階層プロジェクト、CLI ツールにおいて、実行時のカレントディレクトリはコマンドの呼び出し元によって変動する(プロジェクトルート、サブパッケージ、ツールディレクトリなど)。
- `path.resolve(process.cwd(), '..')` のような固定階層の相対パス解決は、実行場所によって指し示す親ディレクトリがずれるため、ファイル消失や誤動作の温床となる。
- **Ancestor Traversal 原則**:
  1. 環境変数(例: `PROJECT_DIR`)が明示されている場合はそれを最優先とする。
  2. 未指定時は、カレントディレクトリから親階層に向けて特定の設定ファイルやマーカー(例: `package.json`、`.git`)を再帰探索してプロジェクトルートを動的に特定する。
  3. この探索により、どのサブディレクトリからサーバーやスクリプトを起動しても、常に正確なプロジェクトルートがバインドされる。
