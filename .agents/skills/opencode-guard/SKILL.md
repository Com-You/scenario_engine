---
name: opencode-guard
description: OpenCode用のガード機構（外部ディレクトリハードブロック・ユーザーTMP配下の一時スクリプト作成時にガイド出力）をプロジェクトに導入する。OpenCode専用。Use when applying OpenCode external-directory blocks or the temp-script guide to a project.
metadata:
  triggers:
    - OpenCode 外部アクセスブロック
    - 一時スクリプト作成時のガイド
    - OpenCode config policies 追加
---

# OpenCode ガード機構（opencode-guard）

このスキルは OpenCode(V2)専用の2つのガード機構を定義する。導入手順は「プロジェクトにこのスキルを配布」→「機構1 の設定例を `opencode.json` に追加」。

## 機構1： プロジェクト外アクセスのブロック（ランタイム強制）

プロジェクトルート(または `.opencode/opencode.json`)に以下を追加。V2 ネイティブ形式。ハードブロック(プロンプトなし、"Allow always" でも上書きされる)。

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "policies": [
    { "action": "tool.use", "resource": "external_directory:*", "effect": "deny" },
  ]
}
```

- 対象: read / edit / write / patch の外部パス(Location と非ルートプロジェクトワークツリーの外)。shell の外部cwd・推論ディレクトリ。
- 効果: `Blocked by configuration policy`(ポリシー違反エラー)。
- V1 互換形式も同等(`permission.external_directory: {"*": "deny"}`; 参照 `docker/opencode.json.sandbox`)。
- デフォルトでは `external_directory` は許可されている(migrate-v1 警告済み)。設定なしではブロックされない。

## 機構2： 一時スクリプト作成時のガイド出力（行動ルール）

作業中、エージェントがユーザーの TMP フォルダ(このマシン: `C:\Users\YUTO KOMURA\AppData\Local\Temp`)配下の一時スクリプト(検証ヘルパー・フィックスチャ等)を作成しようとしたら、**作成せず**、代わりにガイドを出力する。

```
（一時スクリプトの作成を保留します）
ユーザーの TMP フォルダへの一時スクリプト作成は避けることを推奨します:
OS/他プロセスが定期的にクリーンアップし、削除されやすく・共有環境での衝突にもつながります。
代わりに:
- `%TEMP%\opencode`(環境上既作成済み・外部アクセス済み、環境情報に記載)
- プロジェクトフォルダ配下のローカルパス
必要なら続行の指示をください。
```

- 例外: ユーザーが明示的に「続行」を伝えたら作成する。
- 判定はベストエフォート。判定に自信がない場合は安全側(このガイドを出す)。


注意: 機構1 を有効化している場合、%TEMP%\opencode もブロック対象になるため、プロジェクトフォルダ配下のローカルパスを優先する。
## 配布する場合

1. スキルをプロジェクトに配布(OpenCode なら `.opencode/skill/opencode-guard/`)。
2. 機構1 の設定例をプロジェクトの `opencode.json` として追加。
3. 機構2 はスキル本文の通りエージェントに伝える。

## 制約

- 機構1 は OpenCode V2 推奨形式(V1 形式は互換メモのみ)。
- 機構2 はランタイム強制ではなくエージェントへの指示(ベストエフォート判定を含む)。
