# Retro: generation-hardening

- 日時: 2026-12-20
- ループ: `docs/loop/generation-hardening.md`（L4）
- 結果: generation-pipeline Retro の残余 [提案] のうちコード・テストで閉じられる小改善を実装。verify 859 passed / architecture Tier1 0・exit 0 / generation テスト 301 passed（287 + smoke 14）/ 4ペルソナの実装ゲート R1 全員承認（[重大]0 / [警告]0）。

## うまくいったこと

- 実装担当と独立テスト担当を分離。テスト担当は実装を読まず契約から回帰テスト 14 本（18 ケース）を追加し、既存 269 テストは無修正で通過した。
- `run_cli` の既定 env を許可リスト化しつつ明示 env の透過を維持。stdout 1 MiB 有界捕捉は実 subprocess（1 MiB ちょうど／+1／無限出力／大 stderr／タイムアウト／不正 UTF-8）で表明した。
- 固定名 `.tmp` を廃止して `mkstemp`＋`os.replace` に変更。受害者ファイルへのハードリンクを事前設置するテストで、symlink/ハードリンク追従の余地を Windows 権限なしで決定的に検知できるようにした。
- 前回 [提案] だった 24 KiB ちょうど境界、CLI `cli_flags` 厳密キー、`add_pending` の `max_items` 直接拒否、`tags` tuple、`CastMember` 空 `forbidden` 拒否をテストで固定した。
- spec / design を同時に同期し、4ペルソナの実装ゲート R1 が全員一発承認（[警告]0）となった。

## 詰まったこと

- 大きな詰まりはなし。`run_cli` のスレッド/プロセス後始末は複雑になったため、実 subprocess 境界テストとセキュリティの独立プローブで補強した。
- ハードリンクによる symlink 代替テストは Windows 権限不要で有効だったが、POSIX 環境での symlink 直接テストは未実施。

## 改善提案（次回）

1. `run_cli` のドレインスレッド join がタイムアウトした場合（孫プロセスがパイプを保持して子が先に終了した等）、現状は部分出力を成功扱いする。join 後の `is_alive()` を検査して `GeneratorError` にする硬化を次回候補として残す。
2. 明示 `env` は許可リストを通さずそのまま渡す契約のため、公開 `run_cli` の docstring に注意喚起を追加するか、利用を限定する。
3. ディレクトリ自体が symlink の場合の追従（`work` / `run_dir`）、stderr の累積上限、CLI 封じ込めの symlink/junction 直接テスト、POSIX 環境での symlink 書込テスト、明示 env の非 allowlist キー透過表明は次回候補。
4. 実 opencode CLI での deny 実効性・設定優先順位は有料 API・外部依存を避けるため引き続き手動確認待ち（非スコープ）。
