---
goal: return-deadline
status: approved
level: L4
max_iterations: 14
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-21
handoff_from: 2026-12-21 ユーザー指示「新しく次はホラー原作を作成してほしい。以下の感じで一人称ゲームにしたい。場面転換とかもありです。チラズアートとかあるやんあんな感じ」。参照: C:\Users\YUTO KOMURA\Desktop\WORK\シナリオゲー\終端TERMINUS。
---

# Loop Spec: return-deadline

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

チラズアート風（現代日本の日常労働ホラー、淡々とした業務→異化→崩壊、VHS的ノイズ感）の**オリジナル・ホラー原作**を新規に書き起こし、
一人称・場面転換ありのプレイアブルなゲームとして単一HTMLで実装する。原作（bible/plot/state/演出指示/フロー）と
ゲーム（エンジン・UI・コンテンツ・エンディング）をドキュメント駆動で作り、独立テスト・実ブラウザ確認・ペルソナ実装ゲートまで完了する。
舞台は小さな町のレンタルビデオ店「返却期限」。基盤資産（scenario-engine のスタイル）は尊重しつつ、ホラー専用のゲーム層を新設する。

## 対象

- `horror/return-deadline/`（新規）: 原作ドキュメント（bible / plot / state / キャラクター / 演出指示 / フロー・フラグ）とゲーム（HTML/CSS/JS・データ・テスト・dist）。
- 既存の `sample_game/part1_japan1/` は変更しない（別作品）。
- 参照資料: 外部の `終端TERMINUS` プロジェクト（読み取りのみ。同じドキュメント構成を踏襲するが内容はコピーしない）。
- spec / design / tasks / README / 用語集 / ループ記録。

## 完了条件

- [ ] 企画（複数案の統合）と設計のペルソナ承認
- [ ] 原作執筆とゲーム実装・独立テスト
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] 実ブラウザで主要導線・場面転換・全エンディング導線の確認
- [ ] ペルソナ実装ゲート承認
- [ ] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Node/Python テスト、実ブラウザ操作。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要。
