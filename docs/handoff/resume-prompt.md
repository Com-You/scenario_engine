# 引き継ぎプロンプト（新セッション用）

新しいセッションに下のブロックをそのまま貼る。状態は 2026-12-21 時点。

```text
AGENTS.md を読み、このプロジェクト（scenario-engine / フォルダ「検証」）の続きを L4 ループで進めてください。

## 現在の状態（2026-12-21 時点）
- 検証: powershell -File tools/agent/verify.ps1 → inspectionStatus=passed（943 passed）。
  review-architecture.ps1 -FailOn warning → Tier1 0 / exit 0。
- 主要成果（docs/loop/ と docs/tasks/ に記録）:
  - scenario-engine 基盤: domain / pool / selection / story / world / generation（候補プール・条件 DSL・BeatPack・世界シミュレータ・生成パイプライン）
  - サンプルゲーム: sample_game/part1_japan1/ に scenario-engine 1部の製品版サンプル
    『鉄屑の戦記 第1部 日本一編』（22 エンディング・生きた世界・周回）。
  - ホラー: horror/return-deadline/ に4作品アンソロジー（返却期限・閉店ガラガラ・洗濯機は止まらない・管理人室の鍵）を
    日本語/英語で収録。単一HTML dist/return-deadline.html。
  - 小説: novels/（灯台の閉店時間・五秒前の灯・終わらない放課後と咲視点/折衷版）
- 未完了/保留:
  - ループ horror-trilogy・return-deadline は status: approved（実装ゲートはペルソナ承認済み。閉loop承認待ち）。
  - parameterization の Wave 2（generation の N 人化・複数軸・narrative profile、game export の rules/manifest 等）:
    docs/tasks/parameterization/README.md。
  - 実 opencode CLI / LM Studio 接続はこの環境では未検証（HTTP 互換アダプタは実装済み・偽サーバーでテスト済み）。
- git: ルートはローカル git 管理（main）。push はしない。

## 進め方（このプロジェクトのルール）
- 承認が必要な箇所は docs/loop/scenario-engine-board.md のペルソナボード
  （依頼者・アーキテクト・QA・セキュリティ）をサブエージェントでレビューさせ、承認を得て進む。
- 作業単位ごとに docs/loop/ のループ記録と docs/tasks/ のチケットを更新する。
- 変更後は必ず verify.ps1 を実行する（Windows + PowerShell 5.1、python は 3.13、.venv は無し）。
- 実装とテストは別サブエージェントに分ける。テストは実装を読まず契約から書く。
- allow_* は全て false（commit / push / 依存追加は人間ゲート）。
- 日本語を含む JSON・PS ファイルの編集後は ConvertFrom-Json / 読み戻しで妥当性を確認する。
- 注意: tools/agent/review-architecture.ps1 はローカル修正済み（モジュール探索パスと
  UTF-8 読み込み）。ライブラリ同期で戻る可能性があるため、動かない場合は同じ修正を再適用する。

## 最初にやることの推奨
1. 上記の検証を再実行して現状を確認する。
2. 未完了ループの閉loop承認を求める（または parameterization Wave 2 など次の作業を選ぶ）。
3. 次に進める作業をユーザーに選ばせる。
```
