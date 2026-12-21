# Retro: parameterization

- 日時: 2026-12-21
- ループ: `docs/loop/parameterization.md`（L4）
- 結果: 4視点レビュー（pool/story・world・generation・game/export）を統合し、Wave 1 を実装。pool は participants 1〜4・位置/話者トークン a〜d・`participants_mode`（exact/subset/superset）、world は `WorldSettings.rules`（遭遇確率・出来事数・候補上限・クールダウン・記憶窓）・`primary_axis`・`AxisDef.gate` を既定不変で導入。verify passed / architecture exit 0 / pool+world 266 passed / Node 135 pass / 4ペルソナ実装ゲート承認。

## うまくいったこと

- 4つの独立レビューで、パラメータ化の候補を層別に洗い出し、Wave 1/2 に優先順位付けできた。
- 既定値を現行と同一にしたため、golden を含む既存テストの意味を保ったまま拡張できた。
- 型・範囲・未知キーの検証を追加し、旧 settings JSON の後方互換も確保した。

## 詰まったこと

- participants 上限の変更が既存テスト（3人拒否）と衝突し、テスト更新が必要だった。
- レビューで指摘された課題（generation の N 人化、効果配分、export の rules 等）は数が多く、Wave 2 に回す必要があった。
- ゲーム層の RULES と main.js の定数の二重管理は残っている。

## 改善提案（次回）

1. Wave 2（generation の participants N・band 複数軸・narrative profile、pool の `effects_multi`、game export の `rules`/`manifest`）に着手する。
2. ゲーム層の数値は export の `rules` に寄せ、engine が既定値へマージする形にする。
3. `primary_axis` の挙動反映テストと、非 romance 軸への gate 適用の表明を追加する。
