# 1部ゲーム接続（Part 1 game integration）

- ステータス: 実施中（2026-12-20）
- 目的: Python の scenario-engine で検証済みの会話データを、鉄屑の逃走経路の1部（esports / 日本一編）へ接続する。
- 関係: 設計は `docs/design/game-integration.md`。ゲーム側のフォルダは `鉄屑の逃走経路-cdd13539-d350-43fe-acdf-ba59e421877b (1)/`。

## 実施済み

### Python 側

| 成果物 | 内容 |
|---|---|
| `src/scenario_engine/game_export.py` | 1部の設定・33場面をゲーム向け camelCase JSON へ変換し、TS 定数モジュール文字列を生成する |
| `scripts/export_field_talk.py` | 上記を `src/field_talk_data.ts` として書き出す |
| `tests/test_game_export.py` | 構造・決定性・JSON往復・story 節・TS識別子の検証（10 tests） |

### ゲーム側

| 成果物 | 内容 |
|---|---|
| `src/field_talk_data.ts` | 生成データ。33場面、キャラ3人（player→`esports_hayato`、minato→`esports_minato`、akagi→`esports_akagi`）、軸・帯域・場所・時間帯を含む |
| `src/field_talk.ts` | 関係値・場所・時間・フラグで場面を選び、台詞のプレースホルダを展開し、効果を保存データへ適用する |
| `src/esports.ts` | `EsportsSave` に `relationships` / `talkFlags` を追加し、既定値と `sanitizeEsportsSave` の再構築にも追加 |
| `src/esports_ui.ts` | 試前会話の末尾に field talk の行を追加し、会話終了時に効果を保存する |

### ビルド

`pf-build` は無いため、`dist/bundle.js` の inline sourcemap と現行 src の一致を前提に esbuild で再構築した（元の bundle は `.agent-tmp/bundle.before-fieldtalk.js` へ退避）。

```powershell
npx -y esbuild "鉄屑の逃走経路-.../src/main.ts" --bundle --format=esm `
  --outfile ".../dist/bundle.js" --sourcemap=inline `
  --external:three --external:three/addons/* --external:@dimforge/rapier3d-compat
```

## 検証

| 層 | 結果 |
|---|---|
| Python | `verify.ps1`: **563 passed**、ruff・mypy OK |
| TS 純関数 | Node の型ストリップで、場面選択→台詞展開→効果の保存・加算を実行し OK |
| 実ブラウザ | ローカルサーバーで起動。コンソールエラーなし（three.js の WebGL 精度警告のみ）。デバッグフックで試前会話を開き、field talk 4行が赤城・ミナト間で表示されることを確認 |

## 未検証・限界

- TypeScript の型チェックは未実施（tsconfig・tsc が無く、esbuild は型を検査しない）。
- field talk は既存の会話オーバーレイ内への差し込みで、歩行できるフィールドパートではない。
- 関係値の保存は実装したが、UI 表示とロード後の選択変化は未確認。
- 試前会話を閉じるたびに効果が加算されるため、二重適用の扱いは仕様として要確認。
- 1部の会話内容の正本（小説第二稿／小説シナリオプロジェクト／ゲーム esports 台本）は未決定。

## 次の候補

1. フィールド会話パート（歩行→接近→発火）を既存マップ上に最小実装する。
2. 関係値の可視化と、保存済み関係値に応じた選択変化の確認。
3. 1部の正本を決め、台詞データを正本へ合わせる。
4. TypeScript の型チェックを導入する（tsconfig と tsc の追加）。
