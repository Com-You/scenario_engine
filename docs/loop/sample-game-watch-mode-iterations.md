# Loop Iterations: sample-game-watch-mode

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/sample-game-watch-mode.md`。

## 開始（2026-12-21）

- ユーザー指示「眺めるだけでストーリーが展開されていくもので今回のサンプルゲームのシナリオを作り直して。実際のその画面もだして録画しながら進めることはできますか？」を受けて開始。
- 録画はこの環境では不可のため、実ブラウザのスクリーンショット連続で代替する方針を記録。

## Iteration 1（2026-12-21）: 実装

- UI 担当サブエージェントが `index.html` / `src/main.js` / `src/styles.css` にウォッチモードを実装:
  - `#btn-watch`（タイトル）、`#watch-controls`（`#watch-label` / `#btn-watch-pause`（`aria-pressed`）/ `#btn-watch-speed` / `#btn-watch-exit`）、`#app[data-watch="on"]`。
  - 120ms の単一ポーリング＋`readyAt` 方式。会話自動送り（600ms・2x は 300ms）、章カード・決断・自由行動（同席 NPC がいれば交流／体力 30 未満は休む／それ以外は素振り）・試合（attack 作戦、精度は FNV ハッシュで 60〜95）を自動化。エンディング 8 秒後に seed+1 で周回。pause でポーリング・台詞タイマー・ゲージ rAF を停止、exit で全停止してタイトルへ。
  - 既存の手動プレイ・エンジンは不変。

## Iteration 2（2026-12-21）: 実ブラウザ確認

- 単一HTML（764,278 バイト）を in-app ブラウザで起動し、「眺める」→ 自動で章カード → p1_01（4/8行）→ Day1 夕方の交流（関係値変動の浮遊表示）と tick 0→1→2 の進行をスクリーンショット3枚で確認。コンソールエラー 0。
- 同セッションで pause（`aria-pressed=true`・2.5秒待っても tick 13 のまま）→ resume（tick 14）→ speed（1x→2x 表示）→ exit（タイトル表示・state クリア・以降 tick が進まない）を実ブラウザで確認。
- 周回（エンディング後の seed+1 再開始）は実時間では長いため、実装担当のヘッドレス Chrome（仮想時間で26回のエンディング後に周回）の証跡と、`main.js` の `watchExit`/`returnToTitle`/`stopAllLoops` のコード確認で補完する。
- 検証: `verify.ps1` → `inspectionStatus=passed`。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。Node 124 pass（engine 106・world 3・dom_wiring 15）。

## Iteration 3（2026-12-21）: 静的監査の追加

- QA の [警告]（ウォッチモードの静的監査ゼロ）に対応するため、独立テスト担当へ `dom_wiring` への ID/属性検査の追加を依頼。
- 実装ゲート: 依頼者・セキュリティ・アーキテクト=承認、QA=条件付き（上記監査の追加待ち）。
