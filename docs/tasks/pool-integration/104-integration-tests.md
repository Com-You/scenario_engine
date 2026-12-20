---
id: pool-integration-104
status: todo
priority: high
depends_on: [pool-integration-101, pool-integration-102, pool-integration-103]
phase: implement
spec: docs/spec/pool-integration.md
design: docs/design/pool-integration.md
touches: [tests/test_pool_integration.py]
do_not_touch: [src/, docs/, scripts/]
---

# Task 104: 統合テスト（AC-19〜AC-28）

## 目的

契約と design だけから、pool 統合の受け入れ基準を独立に表明する。

## 対応 AC

AC-19〜AC-26、AC-28（テストで表明）。AC-27 は 103 の architecture コマンドで表明する。

## 対象・変更内容

`tests/test_pool_integration.py` に design §テスト方針の全テストを実装する。含めること:
- AC-19 は golden 一致＋counting policy 0回＋2tick延長一致（RNG検知）
- AC-20 はペア逆順も一致
- AC-22 は queue 単体（999/1000/1001）＋ world 経由（理由と正準ペア）
- AC-24 は feelings/pool/pending/RNG/Episode/tick/ペアフラグの巻き戻り
- AC-25 は改竄拒否（上限・status・語彙・pair未知・next_id矛盾・bool・負数）と復元後の継続
- sentinel 非漏洩（秘密風文字列・絶対パスがエラーメッセージに出ない）
- eval/exec/シェル不使用の AST 検査（`pool/pool.py`・`pool/pending.py` 対象）
- architecture の allowed[] が効くこと（最終ゲートで確認する旨をメモに残す）

## 受け入れ基準

- [ ] `python -m pytest tests/test_pool_integration.py -q` がパス
- [ ] `python -m mypy tests/test_pool_integration.py` がパス
- [ ] 実装に合わせた表明の弱体化をしていない（失敗は報告）

## メモ

実装（`src/scenario_engine/pool`・`world`）を読まずに契約から書く。契約先行で RED を確認したログを残す。
