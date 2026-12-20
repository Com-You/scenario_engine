---
name: scenario-game
description: チャット型シナリオゲー（React・広告マネタイズ用）を制作する。雛形コピーから分岐設計、執筆、Test-ScenarioQuality.ps1による検証合格、game_data.json書き出しまで自動進行する。Use ONLY when ユーザーが「シナリオ」「シナリオゲー」「シナリオゲーム」「チャット型ノベル」「ノベルゲー」「game_data.json」のように、シナリオゲーム制作・改稿・検証を求めたとき。小説執筆には使わない。
metadata:
  triggers:
    - シナリオゲーム
    - シナリオゲー
---

# シナリオゲー制作

チャット型ノベルゲーム（1タップ=1セリフ／広告PVマネタイズ）を制作する手順。
**権威ファイル**（必ず最初に読む。本スキルは要約であり、矛盾時はこちらが正）：

1. `シナリオゲーム制作ワークフロー.md` — 全工程の手順
2. `シナリオゲーム制作ルール.md` — 収益化3原則・データ形式仕様

小説ワークフロー（`小説執筆ワークフロー.md`）とは**別系統**。混ぜないこと。

## 追加リソース(必要なときだけ読む)
- **Phase C 執筆・自己改善・レビュー分岐** → [references/writing-pipeline.md](references/writing-pipeline.md)
- **データ形式チートシート・検証コマンド** → [references/data-format.md](references/data-format.md)
- **導入先パスの読み替え** → [references/path-adaptation.md](references/path-adaptation.md)

## 起動

- 新規： 「_テンプレートからシナリオ『{作品名}』を開始」
  → `_テンプレート/シナリオプロジェクト雛形/` を `{作品名}/シナリオプロジェクト/` にコピーして Phase A へ。
- 続き・改稿： 既存 `{作品名}/シナリオプロジェクト/` に対し該当フェーズのみ実行。

ユーザーの承認なしに Phase A→E まで自動で進めてよい（各フェーズ完了時に簡潔な報告のみ）。

## 執筆パイプライン（Phase C〜D の多段階構成）

**執筆は必ずサブエージェントで行う。本体が直接書くと過去作品の話者名・設定・簡体字が混入する（実績： 混入事故6件）。**

```
Phase C-1: 執筆サブエージェント（シナリオ本文のみ担当）
    ↓ ファイル保存＝引き継ぎ境界
Phase C-2: レビューサブエージェント（scenario-reviewer スキル）
    ・Test-ScenarioQuality.ps1 実行
    ・簡体字スキャン（热/种/谁/间/门 等42種）
    ・話者名整合チェック（bible.md 照合）
    ・判定: pass / polish / rewrite を出力
    ↓ rewrite の場合のみ
Phase C-3: 修正サブエージェント（scenario-fixer スキル・レビュー指摘箇所のみ修正）
    ↓
Phase D: Test-ScenarioQuality.ps1 最終検証 → 合格 ✓
```

プロンプト必須項目・lessons 注入・分岐表は [writing-pipeline.md](references/writing-pipeline.md)。形式・検証コマンドは [data-format.md](references/data-format.md)。

## 工程サマリ

| Phase | やること | 合格条件 |
|-------|---------|----------|
| A 企画 | 核の問い・ED一覧（称号/危険度/シェア文込み）を bible.md に確定 | ED3〜5（BAD2以上+CLEAR1）、話者名確定 |
| B 設計 | flow.md に全ノード表＋ASCII図。**エンディングから逆算** | 即死BAD2以上（3〜8タップ）/クリア15〜45タップ |
| C 執筆 | scenarios/chNN_xxx.md を形式仕様どおり執筆 | 形式仕様厳守（[data-format.md](references/data-format.md)） |
| D 検証 | Test-ScenarioQuality.ps1 を実行し合格まで修正ループ | 判定「合格 ✓」（WARNは意図を state.md に記録すれば可） |
| E 引き渡し | ConvertTo-ScenarioJson.ps1 → game_data.json、完成報告.md 更新 | JSON書き出し成功 |

完了後： `state.md` 更新 → 最後に `Copy-Item -Recurse` で `{作品名}/シナリオプロジェクト_第N稿` としてスナップショット。

## 教訓【必読】

1. .ps1 / .psm1 ファイルは必ずUTF-8（BOM付き）で保存（PowerShell 5.1 がBOMなしをANSI扱いにする）
2. 本文編集は Edit ツールで個別に。一括置換スクリプト禁止
3. 設計（flow.md）前に執筆しない。全ED確定後に本編を書く
4. 文字数が不足する場合はメッセージ追加より「行の密度上げ」優先
5. **シナリオ執筆は必ずサブエージェントで行う。** 本体が直接書くと前作品の話者名・設定・簡体字が混入する（実績： 混入事故6件）。本体は設計・検証・ドキュメントのみ担当
6. **サブエージェント完了後は game_data.json の存在を必ず確認する。** 約30〜40%の確率でサイレント失敗（空の結果のみ返却）が発生するため
7. レビューは scenario-reviewer スキル、修正は scenario-fixer スキルを使用。ロール境界フェンスを破って別役割の作業を行わせない
8. **執筆開始前に lessons.md を必ず読み、失敗パターン対策をプロンプトに注入すること。** 自己改善ループの起点となる操作
