# データ形式と検証コマンド

## データ形式チートシート（解析スクリプトが機械的に読む）

```markdown
# ノード: {半角英数_id}

{話者}: {セリフ1行40字以内}        ← 1行＝1タップ＝広告更新1回
-> {自動遷移先ID}                  ← 選択肢なしの場合

選択肢:
- {動詞で短いラベル} -> {遷移先ID}
```

エンディングノードは見出しに【BAD】/【CLEAR】/【TRUE】を付け、末尾に:

```markdown
【エンディング】
- 種別: BAD
- 称号: 「{}」
- 危険度: {}%
- シェア文: 【作品名】{} #ハッシュタグ   ← X投稿そのまま貼れる一文
```

演出指示行（任意・開発向け。JSONの directions に出力される）:

```markdown
◆BGM: {}    ◆SE: {}    ◆画面: {}    ← 種類は自由。プレイヤーには非表示
```

- 開始ノードIDは必ず `start`。終端以外は選択肢または `-> ` 遷移が必須。
- 話者名は bible.md の登場人物欄と完全一致（表記揺れ禁止）。地の文は `ナレーション:`。
- Phase E では全体方針を集約した `演出指示.md` を必ず完成させる（◆行と矛盾させない）。

## 検証コマンド

```powershell
powershell.exe -ExecutionPolicy Bypass -File "_スクリプト/Test-ScenarioQuality.ps1" `
  -ProjectPath "{作品名}/シナリオプロジェクト"

powershell.exe -ExecutionPolicy Bypass -File "_スクリプト/ConvertTo-ScenarioJson.ps1" `
  -ProjectPath "{作品名}/シナリオプロジェクト"
```

出力： 文字数実測（UTF-8明示）/ エンディング数 / リンク切れ・孤立ノード / 即死・クリアタップ数。
文字数目標は 2,000〜3,000字（メッセージ合計）。JSONは常に .md から再生成し、手編集禁止。
