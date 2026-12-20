---
id: <機能名>-001
status: todo / in_progress / done
priority: high / medium / low
depends_on: []
phase: implement
spec: docs/spec/<機能名>.md
design: docs/design/<機能名>.md
touches: []
do_not_touch: []
---

# Task 001: <タスク名>

<!-- 地図JA注記: scan の extract_md_lead はこの見出し直下の最初の段落を取得します。新規作成時は <...> を日本語1〜2文で記入してください。段落自体を空欄にした場合は scan で unknown 扱い（日本語率の分母から除外）になります。 -->

## 目的

このタスクで何を達成するか(1〜2行)。

## 対象・変更内容

- ファイル/モジュールの目安
- 変更予定ファイルは frontmatter の `touches:` に列挙する(書式: リポジトリ相対パスを1行1件。並列wave内では必須)。触ってはいけない範囲は `do_not_touch:` に列挙する

## 受け入れ基準

- [ ] `powershell -File tools/agent/verify.ps1` が全項目 OK
- [ ] AC必須参照: `- [ ] AC-01 …（verify＋実地確認）` の形でspecの受け入れ基準IDを列挙すること（自由記述のみの基準は残さない）
- [ ] (テストの追加・更新が済んでいる)

## メモ

実装時の注意点、参考箇所など。

> docs/tasks 配下をフォルダ分けする運用（pending / backlog / done / release＋索引 README）は [task-lifecycle-readme-template](task-lifecycle-readme-template.md)。done への移動時は索引更新を忘れない。

> 設計→実装の引き継ぎ時は [design-implement-handoff](design-implement-handoff.md)（非目標・未決 id・実装側の戻り契約）を併用する。touches / do_not_touch / spec / design は本チケットの frontmatter が正。

> E2E / 検証タスクのとき: 証跡は本メモ・スクリプト出力 JSON・CI ログに残す。
> **「結果を docs/notes/ に残す」と書かない。** notes は検証から得た気づきのみ(note-template・skills/knowledge)。

## 完了報告の証跡セット（必須）

完了報告には次を省略なく含める（再計算・再現の根拠）。**合否判定は件数一致ではなく exit code / NG0 を正とし、件数は従（参考値）とする。**

- 実行コマンド全文（引数・作業ディレクトリ含む。要約だけでは不可。`-Fast` / `-Full` 等のモード引数も明示する）
- 実行時HEAD SHA（`git rev-parse HEAD` の値。検証対象コミットを特定する）
- 生ログの保存パス（標準出力の全文。repo直下へのAdhocファイル保存は禁止。一時ファイルは `%TEMP%` 配下に分離しパスを記す）
- 終了コード（exit code。スクリプトのサマリ行のモード表記（例: `結果(-Fast): ...` / `結果(Full): ...`）と合わせて記録する）
- NG一覧（NGがあれば全件の名称。NGなしなら「NGなし」と明記する。件数だけでは不可）
- OK・SKIP・NGの内訳（合計だけでなく各区分の件数。SKIP/NGがあれば理由も添える。モード・HEAD・exit code が異なる実行同士の件数比較では差分を異常としない）
- worktree構成（branch名・起点SHA。main直実行かworktreeかも明記する）
- hook実行ログの有無（実行した/していない。した場合は保存パス、していない場合はその旨を明記する）

受け入れ基準の書き方：件数一致（例: 「○○件であること」）を受け入れ基準にしない。`NG 0` / `exit 0` で書くこと。

件数定義の統一雛形（何を数えた件数かを明記する）:

```
総数=N（内訳: OK=a, SKIP=b, NG=c）。分母の定義: <何を1件と数えたか（例: verify.ps1の最終判定行の総数）>。除外: <分母に入れなかったものと理由。無ければ「なし」>。
```
