# Tasks: roleplay-engine

仕様: `docs/spec/roleplay-engine.md` / 設計: `docs/design/roleplay-engine.md`

- [x] 設定パック、関係の状態、役ごとのLLMによる周回
- [x] 札付け、足りない場面の検出と補充
- [x] 自由入力の対応づけ、返事の選択、端末とサーバーの切り替え
- [x] 3役・1場面の例（ブラウザ）
- [x] logitによる選択と、それに合わせたプロンプト
- [x] 恋愛を前提にしない関係の定義と、ゲーム側の出来事
- [x] 恋愛が主役ではない例（`data/packs/dungeon`）
- [x] プレイヤーのいない間の、ほかの役どうしの行動と関係の変化
- [x] 筋のある1週間の物語と、SLMによる周回（`data/stories/part1_week.json`）
- [ ] 筋のある物語を遊べる画面（自由入力と、別行動の選択につなぐ）
- [ ] 本番用のLLMとSLMの選定
- [ ] 候補の人による確認工程との接続
- [ ] Unity 用の部品
