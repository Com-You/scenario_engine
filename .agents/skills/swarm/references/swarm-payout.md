# swarm 払い出し型リファレンス(OpenCode V2)

本ファイルは `SKILL.md` の第2モード「払い出し型」の詳細である。単一ツリー手順は `swarm-setup.md` を参照。必要なときだけ読む。

## 0. 規模判定(最初に行う)

- チケット≤2 または 共有file≥3 に該当したら払い出し型を使わず、main が軽量直行手順で片付ける: (1)implement (2)軽量検査 (3)承認・マージ。manager不要。共有部≥30% の場合も同様に単一ツリー手順を使う。
- いずれも「または」条件でありANDではない。

## 1. 深さの設定(必須)

孫(管理者またはワーカーまたは確認者)を許可するには深さを2にする。既定は1で、サブエージェントはさらに子を起動できない。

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

## 2. 起動木と権限(必須)

manager がワーカーと確認者を起動できる許可を入れる。ワーカー・確認者は孫起動を拒否する。ルールは順に評価し、最後に一致したものが勝つ。

```jsonc
{
  "experimental": { "subagent_depth": 2 },
  "agents": {
    "manager": {
      "mode": "subagent",
      "permissions": [
        { "action": "subagent", "resource": "*", "effect": "deny" },
        { "action": "subagent", "resource": "worker-*", "effect": "allow" },
        { "action": "subagent", "resource": "reviewer", "effect": "allow" }
      ]
    },
    "worker-a": {
      "mode": "subagent",
      "permissions": [
        { "action": "subagent", "resource": "*", "effect": "deny" }
      ]
    },
    "reviewer": {
      "mode": "subagent",
      "permissions": [
        { "action": "subagent", "resource": "*", "effect": "deny" },
        { "action": "edit", "resource": "*", "effect": "deny" }
      ]
    }
  }
}
```

- 組み込み `general` はサブエージェント起動を拒否、`explore` は編集不可中心のため、そのままでは管理者・ワーカーに向かない。専用エージェントを用意する。
- reviewer は worker の子にしない(深さ超過防止)。manager が両方を並列に起動する。
- reviewer の検証実行権: 対象worktree内の読取と検証コマンド実行のみ可とする(権限例は§2のとおり。検証実行は既定allowの read/shell を用い、明示denyしない)。編集またはbranch作成は禁止する。

## 3. 置き場所(プロジェクトごと推奨)

| 置き場所 | 用途 |
|---|---|
| 払い出し先 `.swarm-worktrees/swarm/<slug>-<nn>` | 作業ごとの隔離worktree。repo内定型（gitignore済み）。repo外配置はガード（external_directory deny）で到達不能になるため不可 |
| プロジェクト `opencode.json` | 深さ・権限の実設定。並列開発する案件だけ2にする |
| グローバル `~/.config/opencode/` | どこでも使う場合。小さな案件で誤発火するため非推奨 |

※公式ドキュメントの正規形は `.opencode/skills/`(複数形)。V2は単数形 `.opencode/skill/` も発見する(Migrate-V1)ため、本ライブラリ既定の配布先(`.opencode/skill/`)でも動作する。

## 4. 受付キューと優先度

- 新規作業は受付キュー(タスクチケットの `pending` 相当)に積み、FIFOで払い出す。
- `urgent` のみ先頭割込可。それ以外は順番待ち(飢餓防止のため同一チケットの連続後回しは3回まで)。
- 全体worktree上限: 5。超過分は待機させる(managerあたり並列3以下、TTL60分)。

## 5. ノンプリエンプトと例外

- 原則: 実行中の払い出しは最後まで走らせる(ノンプリエンプト)。新規は空き待ちか別managerを立てる。
- 例外: `urgent` かつ見積15分未満の小作業に限り、最も進捗の遅い1件を凍結して差し替える。凍結分はキュー先頭へ戻す。

## 6. SSOT一括レーン(共有更新の直列化)

- `structure.json` 等の単一情報源は manager が所有を宣言する。worker は Read のみとし、変更が必要なら manager 経由で直列化する。
- 共有更新が連続3件を超えたら統合を1回に束ねる(更新頻発時の隘路緩和)。

## 7. 中間ゲート(worker→reviewer)

- worker は軽量検査必須: 対象差分の lint + 型チェック + 関連単体テスト。通過したものだけ reviewer へ渡す。
- フル検証(`verify.ps1` 全体 + 統合差分の全テスト)は main が統合後に1回だけ実行する(帰属特定の速さとコスト集約の両立)。

## 8. reviewer審査と事前承認フロー

- reviewer は手順7の検証実行権の範囲で確認し、`diff` と ログ と worktree パスを証拠に合否のみ返す。
- 不合格・競合は manager が直さず該当 worker へ差し戻す(最大2回)。超過は回収して縮退(単一ツリー手順へ)。
- manager の rebase/統合操作は main または reviewer の事前承認が必要である(手順番号8)。承認なき統合を禁止する。

## 9. TTL回収手順(主体: main)

1. 証拠保全: `diff` または ログを退避する(掃除より先に行う)。
2. 凍結: 対象worktreeでの作業を止める。
3. 停止: worker を停止し、チケットをキューへ再投入する。
4. 解放: worktree を削除して上限を空ける。

- manager の最終報告から10分無応答の場合も main が切り替えて回収する(N=10分は既定値であり、実測で調整する)。
- orphan(所有者不明のworktree)は定時掃除で回収する。未追跡ファイルも掃除対象だが、削除は証拠保全の後に行う。

## 10. 統合・マージ・掃除

1. manager が順次 rebase して統合準備する(事前承認済みの範囲のみ)。
2. main が統合後にフル `verify.ps1` を1回実行する。
3. 人承認の後、main が `--no-ff` でマージする。
4. 成否を問わず worktree を削除し(`worktree remove` + branch 削除 + prune)、orphan 掃除と cost 記録を行う。

## 11. 縮退条件(再掲)

- 共有部≥30% または 共有file≥3 または チケット≤2 → 単一ツリー手順(小規模は軽量直行手順)を使う。
- 縮退時は払い出し型の機構(worktree・reviewer分離)を使わない。

## 12. 検証手順

1. `opencode.json` に深さ2と権限を書く。
2. opencodeを再起動する。
3. 払い出しを依頼し、管理者がworktree払い出し→ワーカー起動→reviewer審査→統合準備まで進むか確認する。
4. 起動できない場合: 深さの位置(`experimental` 配下)・権限の最後勝ち順・ワーカーIDの綴り・エージェントの `mode: subagent` を確認する。
5. 終了後は `tools/agent/verify.ps1` で検証する。

## 13. 明示呼び出し

自動発火を待たずに使うときは `swarmの払い出し型で並列して` と依頼する。`@swarm` のようにID指定でも読み込める。読み込み時は選択中エージェントの `skill` 権限も確認される。
