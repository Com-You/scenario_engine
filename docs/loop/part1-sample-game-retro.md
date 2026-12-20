# Retro: part1-sample-game

- 日時: 2026-12-20
- ループ: `docs/loop/part1-sample-game.md`（L4）
- 結果: scenario-engine の1部データ（5キャラ・33場面・16 Beat・4時間帯・3軸）を export し、単一HTMLで遊べるサンプルゲーム「鉄屑の戦記 第1部 日本一編」を `sample_game/part1_japan1/` に作成。verify 895 passed / architecture Tier1 0・exit 0 / Python export・build テスト 36 passed・Node エンジンテスト 54 passed / 実ブラウザ操作確認済み / 4ペルソナの実装ゲート承認（R2 で全員 [重大]/[警告] 0）。

## うまくいったこと

- `world-foundation-concept.md`（時間帯・日常行動・自律NPC・関係値・記憶）、`saga-flow.md`（準備→フィールド会話→ブリーフィング→戦闘→帰還）、`game-integration.md`（単一HTML・実行時LLMなし・export）、`ui-interaction.md`（キャラステージ・関係バー・場所連動色）を確認し、既存3D基盤を改造せず軽量な単一HTMLサンプルとして具体化した。
- 実装を「Python export/build」「JS エンジン」「UI」の3サブエージェントに分離し、契約（spec/design）を先に確定して並列実装。独立テスト担当は実装を読まず契約から Python 35 ケース＋Node 49 テスト（追加後 54）を作成した。
- 単一HTML（236 KB）にデータ・CSS・エンジン・UIを完全インライン化し、外部通信・CDN・eval/Function なしを機械検証。実ブラウザで「はじめから→ストーリー送り→交流→会話→練習→タイトル→つづきから復元」を実操作しコンソールエラー0を確認した（UI担当 Playwright 75+21 チェックも成功）。
- ローカル git 履歴をベースライン→実装→テスト→ドキュメントの単位で残した（push なし）。

## 詰まったこと

- 生成データの `characters` が配列である点を UI 担当が実装時に発見し、UI 側で配列/オブジェクト両対応に正規化して解消。spec/design のデータ形状記述をより明確にすると将来の齟齬を減らせる。
- UI のアクション説明・整備 disabled 判定でルール定数（練習上昇値・整備費用など）を UI 側に複製している（engine と二重管理、非ブロッキング [提案]）。
- ブラウザ実操作の一部自動化は pointer click が要素位置取得に失敗するケースがあり、DOM click と UI 担当の Playwright 検証で補完した。ブラウザ層は `verify.ps1` の対象外（手動/サブエージェント検証）。
- `sample_game_export` は `docs/architecture-rules.json` の層宣言に未登録（現状逆向き依存なし、非ブロッキング [提案]）。
- spec の細部に実装と無関係な残語タイポ（「軸/ suit」）があり、ゲートで修正した。

## 改善提案（次回）

1. 練習上昇値・整備費用/上限・バイト報酬などのルール定数を engine 側の共有定義に寄せ、UI は表示のために参照するだけにする。
2. `docs/architecture-rules.json` に `sample_game_export` への既存層からの逆依存禁止を1契約追加する。
3. ブラウザ実操作（主要導線・単一HTML起動・コンソールエラー0）を Playwright 等のスクリプト化されたテストとして `verify.ps1` から実行可能な形に切り出す。
4. `_assert_no_external_references` でプロトコル相対 `url(//…)` も検出する。`load_part1_story` の入力上限・BOM・NaN 検証も必要なら追加する。
5. 6部サーガの他部展開・既存3D基盤との接続（U-005〜U-009）は別タスクで扱う。
