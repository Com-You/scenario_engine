---
id: story-layer-005
status: done
priority: high
depends_on: [story-layer-003]
phase: implement
spec: docs/spec/story-layer.md
design: docs/design/story-layer.md
touches: [scripts/story_demo.py, README.md, docs/glossary.md]
do_not_touch: [tests/, src/]
---

# Task 005: デモと文書

## 目的

共通シーン→日常→特別シーン→エンディングのサイクルを実行可能にし、文書を更新する。

## 対象・変更内容

- `scripts/story_demo.py`: `--pack <path>`（省略時は内蔵の固定 pack）と `--seed` を受ける。内部 assert（順序・回数・ticks）の上で最終行 `DEMO OK: fixed=<n> special=<n> ending=<n> ticks=<n>` を出力。成功 exit 0 / 失敗（不正 pack 等）exit 1。
- README の現状・検証手順・**ドキュメントマップ**（story-layer の spec / design / tasks / demo を追加）。
- 用語集（Beat / 共通シーン / 特別シーン / StoryState / StoryRunner）。

## 受け入れ基準

- [ ] `python scripts/story_demo.py` が exit 0 で design の固定行形式を出力し、同 seed で同一出力になる（決定性）
- [ ] 不正 pack で exit 1
- [ ] README のドキュメントマップに story-layer の項目がある
- [ ] `powershell -File tools/agent/verify.ps1` OK

## メモ

出力の正本は design（`docs/design/story-layer.md` のテスト方針）。Task 004 はこの固定出力を表明する。
