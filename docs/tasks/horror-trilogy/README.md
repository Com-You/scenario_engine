# Tasks: horror-trilogy（ホラー追加3本＋日英対応）

- ループ: `docs/loop/horror-trilogy.md`（L4）
- 正本: 本ファイル＋`horror/return-deadline/game_design.md`（既存エンジン契約）＋`horror/return-deadline/bible.md`（世界観の作り方）
- 制約: 単一HTML・実行時LLMなし・外部アセットなし・依存なし・決定的。既存『返却期限』は遊べる状態を保つ。

## 方針

- 既存の共通エンジン（`src/engine.js`）と UI（`src/ui.js`）を**アンソロジー化**して4本を収録する。
- 各ゲームはデータパック（`meta / scenes / actions / puzzles / endings / vignettes / hints`）で定義する（既存 `content.js` と同じ形）。
- 日本語と英語を切り替えられる（UI 文字列・ゲーム本文・エンディング・ヒント）。

## データパック契約

ファイル: `horror/return-deadline/src/games/<gameId>.<lang>.js`（`<lang>` は `ja` / `en`）。
UMD 風に次のレジストリへ登録する:

```js
(function (root) {
  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["closing-time"] = packs["closing-time"] || {});
  game.ja = { meta: {}, scenes: {}, actions: {}, puzzles: {}, endings: {}, vignettes: [], hints: {} };
  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
```

- 既存『返却期限』の `src/content.js` は `games/return-deadline.ja.js` へ移す（内容は変えない）。英語版は `games/return-deadline.en.js` を新規に書く。
- ゲーム一覧: `src/games/registry.js` が `globalThis.RETURN_DEADLINE_GAME_LIST = [{id, order, title: {ja, en}, tagline: {ja, en}, theme: {accent: "#..."}}]` を設定する。
- 構造の同一性: 同一ゲームの `ja` と `en` は**同じキー集合・同じ場面/行動/エンディング ID・同じ配列長**を持ち、全テキストが非空であること（テストで表明）。

## 追加する3作品（新規オリジナル・チラズアート風）

| ID | 仮タイトル（JA / EN） | 舞台 | 怪異の核 |
|---|---|---|---|
| closing-time | 閉店ガラガラ / Closing Time | 深夜のコンビニ | 三度目の来店で、客の顔が商品棚のものになる。廃棄シールの期限が未来の日付。 |
| spin-cycle | 洗濯機は止まらない / The Spin Cycle | 深夜のコインランドリー | 乾燥機から出てくるのは自分の服。洗濯物の中に、まだ濡れている誰かの記憶。 |
| caretaker | 管理人室の鍵 / The Caretaker | 古アパートの管理人 | 空室から物音。住人の名前が毎夜入れ替わる。地下の集合ポスト。 |

- 各ゲーム: 6〜8 場面、20〜40 行動、2〜3 パズル、5〜6 エンディング、vignette 3〜4、ヒント3段。
- 1周 10〜20 分。
- 一人称（主人公の視点）。場面転換あり。

## UI / ビルド

- タイトルにゲーム選択（4本）と日本語/English の切替。
- 設定にも言語切替を置き、選択は `return_deadline_settings_v1` に保存。
- `content()` は選択中のゲームと言語のパックを返す。無ければ日本語・『返却期限』にフォールバック。
- `build.py` は `index.html` のローカル参照タグ（`src/...` の script / stylesheet）を**動的に**インライン化する（固定リストをやめる）。終了タグ拒否・外部参照拒否・dist 用 CSP 差し替えは維持。
- `dist/return-deadline.html`（名称は維持）に4本を収録。

## 検証

- Node: 既存 engine/content/dom_wiring テストを維持しつつ、パック構造（ja/en 一致・全 ID 実在・全 END 本文）、レジストリ4本、言語切替の静的契約を追加。
- Python: `tests/test_return_deadline.py` の Node 実行と build 再現性を 12 資産に更新。
- 実ブラウザ: 4本それぞれ開始でき、言語切替で UI と本文が変わること。
