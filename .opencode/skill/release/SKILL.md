---
name: release
description: リリースノート生成・バージョニング・リリース前確認を行う。リリース準備フェーズで使う。Use when preparing a release: notes, version bump, and pre-release checks.
triggers:
  - リリース準備時
  - releaseして
---

# 06-release: リリース

## 目的
リリースに必要な確認と文書を漏れなく整える。

## 手順
1. **リリース前チェック**:
   - プロジェクト側 `tools/agent/verify.ps1`（配布済みハーネス）が全項目 OK
   - 未完了タスク(`docs/tasks/` の todo / in_progress)がないか一覧化し、残すなら理由を明記
   - 破壊的変更の有無(あれば移行手順を用意)
2. **バージョン決定**: セマンティックバージョニング基準で提案する。
   - 重大=バグ修正 → PATCH、機能追加 → MINOR、破壊的変更 → MAJOR
3. **リリースノート生成**:
   - `git tag` と `git log --oneline` で対象コミット範囲を特定
   - Conventional Commits(feat/fix/refactor/docs/chore)に分類してユーザー視点の文言へ書き直す
   - 破壊的変更は冒頭に警告として明記
4. **報告**: チェック結果 + バージョン案 + リリースノート案を提示。タグ付けや push はユーザーの指示があってから実行。

## 成果物
- リリースノート案(markdown)
- リリース前チェックの結果一覧

## 次のアクション（次の一言）
リリース判定・準備が完了しました。タグ付け・push を行う場合は「**タグ付けして**」とお伝えください（本フェーズではタグ付け・push を行いません）。
