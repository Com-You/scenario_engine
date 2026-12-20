---
name: setup
description: "対話的に開発サイクル環境(AGENTS.md・ルール・フェーズスキル・検証ハーネス)を構築する。Use when the user says セットアップ開始, or wants to bootstrap from the agent-setup folder (例: 「エージェントセットアップのフォルダを見てセットアップして」「エージェントセットアップをもとにセットアップして」「環境構築して」「このライブラリで開発環境を作って」)."
metadata:
  triggers:
    - セットアップ開始
    - エージェントセットアップのフォルダを見てセットアップして
    - 開発環境を作って
    - 環境構築
---

# セットアップ: 開発サイクル環境の構築

## 目的
確認ターンでスキルパックと rules をスタックに合わせて組み立て、プロジェクトに AGENTS.md / rules / フェーズスキル / doc-templates / verify.ps1 が揃った状態を作る。

## 発火例
- 「セットアップ開始」
- 「エージェントセットアップのフォルダを見てセットアップして（ください）」
- 「このライブラリで開発環境を作って」

## 追加リソース(必要なときだけ読む)
- **確認ターン詳細（ターン0〜2・4〜5）** → [references/confirmation-turns.md](references/confirmation-turns.md)
- **ターン3: rules 提案・rule-authoring 分岐** → [references/rules-and-authoring.md](references/rules-and-authoring.md)

## 手順（確認ターン）

質問はバラまかず、**提案表 → まとめて Yes／差分修正**。**承認前に配置しない**。

| ターン | 内容 | 詳細 |
|---|---|---|
| 0 | マスター解決・対象プロジェクト・ツール確定 | [confirmation-turns.md](references/confirmation-turns.md) |
| 1 | 業態・業界（既定=システム開発） | 同上 |
| 2 | スキルパック確認（1枚の提案表） | 同上 |
| 3 | 技術スタック → rules 提案 → rule-authoring | [rules-and-authoring.md](references/rules-and-authoring.md) |
| 4 | AGENTS.md【要編集】下書き確認（概要・スタック・verify の3点必須） | [confirmation-turns.md](references/confirmation-turns.md) |
| 5 | 計画表 → 最終承認 → 配置 → verify（3点未埋めなら配置しない） | 同上 |

ターン5の配置は **`library/structure.json` の categories に従う**（ハードコードしない）。`distribute` / `members` / `<skill-path>` / AGENTS 生成の要点は confirmation-turns を読む。

## 最小導入原則
既定は CATALOG「**コア**」（**skills-core + rules-core + phases + …**）。確認・業界・任意パックは確認ターンで裏付けが取れたものだけ。「全部入り」を既定にしない。後から sync-library「ライブラリから更新」で追加可。

## 禁止
- git init / commit / push は指示がない限り行わない
- 承認前のファイル配置を行わない
- 計画外・structure 外のものを導入しない
- セットアップ中に rule-authoring 成果をライブラリ元ネタへ勝手に追加しない
