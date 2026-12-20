# G2 監督レビュー（成果）

- 日時: 2026-12-19
- 審査方式: 分離可（サブエージェント審査・読み取り専用・独立再実行あり）
- 対象: M1-core の実装・テスト・デモ・契約
- 判定: **条件付き承認（[重大] 0件）**

## 監督が独立確認した証拠

- `powershell -File tools/agent/verify.ps1` → `inspectionStatus=passed`（169 passed）
- `powershell -File tools/agent/review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0（Suppressed 2）
- `python scripts/pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`（exit 0）
- `contract.md` §10 のテスト名がすべて実在。cooldown 境界・used_up・truncated・深いコピー・決定性の両側・effects の方向と順序が実挙動で表明されている。
- エンジンコードにゲーム固有語彙なし。import は宣言どおり（pool→domain のみ、selection は標準ライブラリのみ）。

## [警告] と処分

| 指摘 | 処分 |
|---|---|
| `load_candidates` が `RecursionError` を漏らす | 実装修正＋境界テストを追加中 |
| 条件 DSL 検証テストが薄い | テスト追加中 |
| pool 検証系の抜け（add/limit bool/1 MiB ちょうど/1001件） | テスト追加中 |
| `PendingQueue.enqueue` の型検証が未テスト・契約未記載 | 契約追記済み・テスト追加中 |
| selection の rng/id 異常系が未テスト・id 空の可否が不明 | 契約追記済み・テスト追加中 |
| effects の型異常系が未テスト | 契約追記済み・テスト追加中 |

## [提案] の扱い

- `slot` の削除/`metadata` 化: 今回は保留。エンジンが解釈しないメタデータとして契約に明記済み（ゲーム接続設計の slot 分類に必要）。
- 47パラメータテストの分割: 次回の整備候補として保留。
- README/ゲート更新・reviews 記録: 本ファイルと README 更新で対応。
- spec の approved 化: 人（ユーザー）の承認待ちであることを維持。
- BOM 付き JSON: 拒否を契約に明記（UTF-8 BOM なしが正）。

## 追加判断

- (a) ハーネス修正2点は妥当（既存 review 系スクリプトと同じパターン）。`agent-setup-library` への還流候補。
- (b) `allowed[]` 2件は妥当（層外ファイル限定・理由付き）。将来は分類側で tests/scripts を除外するのが上流の筋。

## 次アクション

[警告] の修正とテスト追加の完了後、verify / architecture / demo を再実行し G3（最終判定）へ。
