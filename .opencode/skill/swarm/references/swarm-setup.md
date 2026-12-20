# swarm 設定リファレンス(OpenCode V2)

本ファイルは `SKILL.md` の前提設定の詳細である。必要なときだけ読む。

## 1. 深さの設定(必須)

孫(管理者→ワーカー)を許可するには深さを2にする。既定は1で、サブエージェントはさらに子を起動できない。

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "experimental": {
    "subagent_depth": 2
  }
}
```

- トップレベルの `"subagent_depth": 2` はV1形式で、V2は警告のうえ無視する。必ず `experimental` 配下に書く。
- `experimental.*` は将来変更・削除されうる。動かなくなったら公式Configの記述を再確認する。

## 2. 起動権限の設定(必須)

親の `subagent` 権限が起動できる相手を決める。子は自分の権限で動く(親の権限を引き継がない)。ルールは順に評価し、最後に一致したものが勝つ。

```jsonc
{
  "experimental": { "subagent_depth": 2 },
  "agents": {
    "manager": {
      "mode": "subagent",
      "permissions": [
        { "action": "subagent", "resource": "*", "effect": "deny" },
        { "action": "subagent", "resource": "worker-*", "effect": "allow" }
      ]
    },
    "worker-api": {
      "mode": "subagent",
      "permissions": [
        { "action": "subagent", "resource": "*", "effect": "deny" }
      ]
    }
  }
}
```

Markdownで定義する場合は `.opencode/agents/manager.md` 等のfrontmatterに同じ項目を書ける。

```md
---
description: 並列作業の管理者
mode: subagent
permissions:
  - action: subagent
    resource: "*"
    effect: deny
  - action: subagent
    resource: "worker-*"
    effect: allow
---

作業範囲を分割し、ワーカーへ指示を出して結果を統合する。
```

注意:

- 組み込み `general` はサブエージェント起動を拒否、`explore` は編集不可中心のため、そのままでは管理者・ワーカーに向かない。専用エージェントを用意する。
- ワーカー側は `subagent: * deny` にして3階層より深くしない。
- スキル自体の表示制御が必要なら `skill` actionも使う(例: 特定エージェントに本スキルのみ許可/拒否)。書式は `permissions` と同じ(最後勝ち)。

## 3. 置き場所(プロジェクトごと推奨)

| 置き場所 | 用途 |
|---|---|
| プロジェクト `.opencode/skill/swarm/` | そのリポジトリだけで使う場合(推奨)。本ライブラリの配布先もこの形式 |
| プロジェクト `opencode.json` | 深さ・権限の実設定。並列開発する案件だけ2にする |
| グローバル `~/.config/opencode/` | どこでも使う場合。小さな案件で誤発火するため非推奨 |

※公式ドキュメントの正規形は `.opencode/skills/`(複数形)。V2は単数形 `.opencode/skill/` も発見する(Migrate-V1)ため、本ライブラリ既定の配布先(`.opencode/skill/`)でも動作する。

設定はグローバルとプロジェクトで重ねて読まれ、スカラーは後読みが上書き、マップはキー結合、権限ルールは追加(append)され最後勝ちで評価される。深度を上げるのは並列開発の案件に絞る。

## 4. 検証手順

1. `opencode.json` に深さ2と権限を書く。
2. opencodeを再起動する。
3. 「swarmで○○と△△を並列して」と依頼し、管理者がワーカーを起動できるか確認する。
4. 起動できない場合: 深さの位置(`experimental` 配下か)・権限の最後勝ち順・ワーカーIDの綴り・エージェントの `mode: subagent` を確認する。
5. 終了後は `tools/agent/verify.ps1` で検証する。

## 5. 明示呼び出し

自動発火を待たずに使うときは `swarmで並列して` と依頼する。`@swarm` のようにID指定でも読み込める。読み込み時は選択中エージェントの `skill` 権限も確認される。
