# Retro: residual-hardening

- 日時: 2026-12-20
- ループ: `docs/loop/residual-hardening.md`（L4）
- 結果: generation-hardening / sample-game-hardening の Retro に残った [提案] のうち、コード・テストで閉じられるものを実装。`run_cli` のドレイン join 未完了を成功扱いせず `GeneratorError` にし、明示 env の危険性を docstring で注意喚起。`load_part1_story` は `stat` 先判定。回帰テストを 6 本追加（孫プロセスによるパイプ保持、env 透過、NaN 経路、サイズ先判定、DOM 監査拡張）。verify 903 passed / architecture Tier1 0・exit 0 / 4ペルソナの実装ゲート全員承認（[重大]/[警告] 0）。

## うまくいったこと

- 2つの Retro に散らばった [提案] を、「コード/テストで閉じられるもの」と「人間ゲート（実 CLI・Playwright・symlink 硬化）」に切り分けて小さく実装できた。
- ドレイン join の回帰は、実 subprocess で孫プロセスが stdout を保持する境界事象を再現し、私有定数の monkeypatch なしで決定的に表明した。修正前は部分出力が返るため赤になることを QA が確認。
- `load_part1_story` のサイズ先判定は `read_bytes` を不発化させても `ValueError` になるテストで、実装の順序を非空虚に固定した。
- 4ペルソナ審査が一発で全員承認（[重大]/[警告] 0）。

## 詰まったこと

- NaN 拒否テストは既存フィールド置換にしても `parse_constant` を単独では固定できない（BeatPack の int 検証でも拒否されるため）。公開 API の観測契約としては満たすが、経路の単独検知は難しい。
- 孫プロセス 6 秒保持 vs join 5 秒の余裕が約 0.9 秒のため、負荷時にはフレーク余地がある。
- `dom_wiring` の allowed[] 検査は `to` の完全一致のみで、部分一致（`sample_game_export.py` 等）は未検出。

## 改善提案（次回）

1. join 回帰の余裕を拡大する（孫 sleep 8s 等）か、パイプ保持イベントをファイル同期で通知して待ち時間を短縮する。
2. NaN の単独検知は `parse_constant` 相当の経路を直接呼べる公開 API がある場合にだけ強化する（無理に内部関数へ依存しない）。
3. `dom_wiring` の allowed 検査を `to` / `file` の部分一致（`sample_game_export` を含む値）へ広げる。
4. 実 opencode CLI での deny 実効性・設定優先順位の確認、Playwright 等のブラウザ自動化、ディレクトリ symlink 硬化は人間ゲートとして残す。
