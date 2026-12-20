# Retro: m2-hardening

- 日時: 2026-12-19
- ループ: `docs/loop/m2-hardening.md`（L4）
- 結果: 7項目すべて完了。verify 300 passed・architecture Tier1 0・デモ固定行 OK。4ペルソナの実装ゲート承認。

## うまくいったこと

- 実装・テストの分離が小さな作業でも機能した。テスト作成ワーカーが実装を読まずに、`MappingProxyType` の代入拒否や `_discard_body` の単体テストを契約から書けた。
- レビューが「部分実装」を見抜いた（項目2の MappingProxyType 未達、`_discard_body` の検知テストなし）。条件付き承認 → 実装修正 → 再承認のループが機能した。
- 最終的に verify 300 passed・architecture exit 0 を維持した。

## 詰まったこと

- 項目2の「MappingProxyType＋next_beat のコピー返却」は、MappingProxyType が deepcopy 不可のため素朴には両立しない。`__post_init__` での包装と `dataclasses.replace` で解決した。
- `_discard_body` のテストは、スタブの headers が実物のインターフェース（get_all）を満たさず一度失敗した（スタブ側を実物準拠に修正）。

## 改善提案（次回）

1. loop-spec の項目は「実装可能な契約」として書く（互いに矛盾する要件を最初に検出する）。
2. 残る [提案]: 重複 Content-Length の単体テスト、length=0 で read を呼ばない表明、Beat.conditions のネストは規約上の読み取り専用である旨の docstring。
3. フレークの再発監視（WinError 10053）は server 側の修正で緩和したが、再発条件は未確定のまま。
