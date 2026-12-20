# インタラクティブストーリー制作・通読レビュー基盤システム (`story-platform`)

<!-- 出典: ストーリー制作基盤・ハーネス還流 (2026-10-12)。固有リポジトリURLは機能要件のため保持。 -->

ノベルゲーム、美少女ゲーム、マルチ分岐シナリオ等の長文インタラクティブコンテンツを、ブラウザ上で実際にプレイ・通読しながらインライン指摘を記録・管理できるフルスタック検証基盤。

## 独立リポジトリ
- **リポジトリURL**: `https://github.com/Com-You/story-platform.git`
- **ライセンス**: MIT License

## 構成概要

本基盤は特定作品の文脈を持たない独立リポジトリとして保守され、各コンテンツ制作プロジェクトからは `setup-story-platform.ps1` を通じて導入・更新されます。

```
story-platform/ (クローン)
├── packages/
│   ├── core/           # 状態エンジン、シーンパース、指摘シリアライザ、整合性バリデータ
│   ├── server/         # Express API サーバー、Host/Origin 検証、安全なファイルサービス
│   └── review-ui/      # Vanilla TypeScript + CSS によるモダンSPAレビューア
tools/
├── setup-story-platform.ps1  # 外部リポジトリからの自動クローン・ビルド・更新ハーネス
└── start-review.ps1          # 自動ブラウザ起動・多重起動防止付きワンコマンド起動スクリプト
story.config.json             # プロジェクトパス設定ファイル（SSOT）
```

### 1. `@story-platform/core`
- **Scene Parser**: YAML frontmatter + Markdown のシナリオファイルをパース。
- **Review Parser / Serializer**: RFC 3339 タイムスタンプ、アンカー行、タグ、ステータス履歴付きの指摘ファイルを双方向シリアライズ。
- **StateEngine**: シーン遷移に伴うキャラクター知識（FACT）や好感度・パラメータの累積計算。
- **StoryValidator**: キャラクターの事前知識違反、未定義フラグ、タイポ検出（WIP明示時以外のリンク切れエラー化）を自動検査。

### 2. `@story-platform/server`
- **セキュリティ境界 (R-06)**: 127.0.0.1 への明示的バインド、Host ヘッダー（`127.0.0.1` / `localhost`）および Origin ヘッダー検証により Cross-Origin リクエスト・DNS リバインディング攻撃を遮断。
- **Safe Write Guard**: ディスクへの書き込み可能領域をホワイトリスト（`docs/reviews/items/` 等）に限定。
- **Ancestor Traversal**: カレントディレクトリに依存せず、親階層に向かって `story.config.json` を動的探索してプロジェクトルートを確実に解決。
- **SOP 保護 (R-07)**: `EADDRINUSE` 時のポート自動インクリメントを禁止し、ブラウザストレージのオリジン分離破壊を防止。

### 3. `@story-platform/review-ui`
- **通読・操作 (ReaderView)**: 自動送り（AUTO）、スキップ、バックログ履歴、巻き戻し（REWIND）、選択肢分岐オーバーレイ。
- **場面演出・HUD**: 背景・時間帯・天気のカットインカード、および画面上部への常時HUDバッジ表示（トグル可能）。
- **インライン指摘 (ReviewInputModal)**: 行ホバーまたはキーボードショートカット <kbd>R</kbd> で即座にメモ・指摘を記録。
- **指摘管理 (ReviewListModal)**: ステータス（open / resolved / rejected）、タグ、シーンごとのフィルタリングと該当行への即時ジャンプ。
- **分岐可視化 (FlowchartModal)**: 全シーンの接続関係をツリー／フローチャートとして描画。
- **リアルタイムバリデーション (InspectorPanel)**: FACT・キャラ知識・タイポの整合性をワンクリックで即座に検証・表示。

### 4. 起動 & 導入ハーネス
- **`tools/setup-story-platform.ps1`**: リモートリポジトリからクローンし、`npm install` および `npm run build` を自動実行。`-Update` で最新版へ更新。
- **`tools/start-review.ps1`**: フォアグラウンドでサーバーを起動しつつ、非同期バックグラウンドジョブが `TcpClient` でポート3000の接続成功を高速検知し、既定ブラウザで `http://127.0.0.1:3000` を自動オープン。多重起動ガード内蔵。
