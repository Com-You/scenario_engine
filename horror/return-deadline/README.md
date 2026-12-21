# 返却期限

2004年の山あいの町のレンタルビデオ店を舞台にした、一人称・場面転換ありのテキスト主体ホラーゲームです。
チラズアート風の「淡々とした業務の反復 → 異化 → 崩壊」を、VHS の質感と Web Audio 合成で表現します。

## 遊び方

- 配布物: `dist/return-deadline.html` をブラウザで開くだけ（単一HTML・オフライン）。
- 開発版: `index.html`（ローカルサーバー経由を推奨: `python -m http.server 8765` → `http://127.0.0.1:8765/horror/return-deadline/`）。
- 操作: テキストはクリック / Enter / Space で送り、選択肢はクリックまたは数字キー。`M` で地図、`I` で持ち物、`Esc` で閉じる。
- 言語: タイトルまたは設定で日本語 / English を選べます。UI と以後に表示される本文が切り替わります（表示済みの行はそのまま）。4作品を同一の単一HTMLに収録しています。
- 一夜（23:00〜4:44）を過ごし、8 種のエンディングのいずれかに到達します。周回でテープ位置・予約票・到達 END が引き継がれます。

## 原作・設計

- `bible.md`: 世界観・人物・怪異・店のルール・エンディング一覧
- `game_design.md`: 実装契約（状態・時間・場面・フラグ・パズル・決定表・UI・テスト）

## ビルド・テスト

```powershell
python horror/return-deadline/build.py      # dist/return-deadline.html を生成
node --test horror/return-deadline/tests/engine.test.cjs
node --test horror/return-deadline/tests/content.test.cjs
node --test horror/return-deadline/tests/dom_wiring.test.cjs
python -m pytest tests/test_return_deadline.py -q
powershell -File tools/agent/verify.ps1
```

## 設計メモ

- 数値・フラグ・判定はプログラム、条件と文章はデータ（`src/content.js`）。乱数は seed 由来のハッシュのみ。
- 実行時 LLM なし・外部アセットなし（CSS / インラインSVG / Web Audio 合成のみ）。
- 点滅は 3Hz 以下で、`prefers-reduced-motion` と「光量抑制」設定で停止できます。
