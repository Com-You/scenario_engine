# Tasks: horror-showdown（ホラー5本の追加＋プレゼン対決＋審査員採点）

- ループ: `docs/loop/horror-showdown.md`（L4）
- 出所: 2026-12-21 ユーザー指示「追加で5本のホラーを異なるサブエージェントに作成させたのちにプレゼン対決をしてください。その後に異なる審査員サブエージェントにスコアしてもらいランキングを作成してください」。
- 基盤: `horror/return-deadline/` のアンソロジー（4作品・日英対応）に5本を追加する。

## 共通契約（執筆5名）

- 出力: `horror/return-deadline/src/games/<id>.ja.js` と `<id>.en.js`、`horror/return-deadline/src/games/pitches/<id>.md`（プレゼン用ピッチ）。
- 形式: 既存パックと同じ UMD 登録（`RETURN_DEADLINE_GAME_PACKS[<id>].ja/.en`）。`{meta, scenes, actions, puzzles, endings, vignettes, hints, endingRules}`。
- 規模（小規模で完成度重視）: 場面 4〜6、行動 10〜20、パズル 1〜2、エンディング 3〜4、vignette 2、ヒント 3段。
- ja/en は同一構造（同じキー・ID・配列長、全テキスト非空）。
- `endingRules` は最後が無条件（`{id: <既定END>, requires: {}}`）。
- 条件・効果は engine が対応するキーのみ。全 action の `scene`/`goto` 実在、全 scene の `actions`/`exits` 閉包、開始場面から全場面到達可能。
- 外部 URL・`</script>`/`</style` を含めない。静的定义のみ。
- 一人称・場面転換あり。チラズアート風（現代日本の日常・労働・怪異）。
- 各ピッチ: 作品名（ja/en）・一行で・あらすじ・恐怖の仕掛け・見どころ・想定プレイ時間（各 200〜400字＋短い英訳）。

## 5作品（テーマ固定・中身は各執筆者のオリジナル）

| id | 仮題（ja / en） | 舞台 |
|---|---|---|
| night-shift-tower | 団地の夜間警備 / Tower Watch | 古い団地の管理人・夜間警備 |
| last-bath | 最終湯 / Last Bath | 山あいの温泉旅館・閉館後 |
| rail-crossing | 踏切の音 / The Crossing | 深夜の踏切と無人駅 |
| photo-studio | 現像液 / Developing | 古い写真館と暗室 |
| midnight-gym | 二十四時のトレッドミル / Midnight Gym | 24時間ジム |

## プレゼン対決と採点

- 各執筆者がピッチ（`pitches/<id>.md`）を提出。
- 審査員5名（別サブエージェント、異なる視点）が、ピッチとパックを読み、各作品を 10 点満点の 5 観点（恐怖の質・独創性・完成度・日本語の読み心地・英語の自然さ）で採点し、短評を付ける。
- 進行役が合計点を集計してランキングを出す。

## 状態

| ID | 内容 | 状態 |
|---|---|---|
| HS1 | 契約確定（本ファイル） | done |
| HS2 | 5作品の執筆（日英＋ピッチ） | done |
| HS3 | レジストリ・UI・テストの更新（5作品追加） | done |
| HS4 | 審査員5名の採点 | done |
| HS5 | ランキング集計・発表・実装ゲート・記録 | in_progress |

## 結果

1位 踏切の音 / The Crossing（220点）＞ 2位 団地の夜間警備 / Tower Watch（214）＞ 3位 最終湯 / Last Bath（212）＞ 4位 現像液 / Developing（198）＞ 5位 二十四時のトレッドミル / Midnight Gym（193）。詳細と観点別の内訳は `docs/loop/horror-showdown-iterations.md`。
