<#
.SYNOPSIS
  Update-Lessons.ps1 — state.md の検証履歴から失敗パターンを抽出・集計し lessons.md を更新する
.DESCRIPTION
  self-improve-loop スキル用の集計スクリプト。state.md の「検証履歴」テーブルを読み、
  失敗パターン列を分類・カウントしてランキング化し、lessons ファイルの
  「頻出ランキング」テーブルを更新する。

  - state.md が存在しない場合は [SKIP] で正常終了（初期状態のプロジェクト対応）
  - lessons.md が存在しない場合は雛形を新規作成
  - PowerShell 5.1 / UTF-8 BOM 対応
  - 失敗パターンの分類は library/skills/self-improve-loop/SKILL.md の分類基準に準拠

  検証履歴テーブルの列検出:
    ヘッダに「失敗」「原因」「パターン」「理由」「内容」「結果」「不合格」が含まれる列を
    失敗パターン列とみなす。見つからない場合は最終列を採用する。
    テーブルが見つからない場合は本文全体から既知パターンのキーワードを正規表現で集計する。

  lessons 更新:
    既存 lessons.md 内の「頻出ランキング」テーブルを差し替える。該当テーブルが
    存在しなければ末尾に追記する。対策文は既知パターンの既定対策を自動補完する。

.PARAMETER StatePath
  state.md のパス。ディレクトリを指定した場合は state.md を補完する。既定: state.md

.PARAMETER LessonsPath
  更新対象の lessons.md パス。ディレクトリを指定した場合は lessons.md を補完する。既定: lessons.md

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File library\harness\content\Update-Lessons.ps1 -StatePath docs\loop\state.md -LessonsPath library\domain\コンテンツ制作\lessons.md

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools\agent\update-lessons.ps1 -StatePath state.md -LessonsPath lessons.md
#>
param(
    [string]$StatePath = "state.md",
    [string]$LessonsPath = "lessons.md"
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

# --- パラメータ正規化（ディレクトリ指定時は state.md / lessons.md を補完） ---
if ((Test-Path -LiteralPath $StatePath) -and (Get-Item -LiteralPath $StatePath).PSIsContainer) {
    $StatePath = Join-Path $StatePath "state.md"
}
if ((Test-Path -LiteralPath $LessonsPath) -and (Get-Item -LiteralPath $LessonsPath).PSIsContainer) {
    $LessonsPath = Join-Path $LessonsPath "lessons.md"
}

# --- state.md 不在は SKIP（初期プロジェクト対応） ---
if (-not (Test-Path -LiteralPath $StatePath)) {
    Write-Output ("[SKIP] state.md が見つかりません: {0}" -f $StatePath)
    exit 0
}

# --- 既知パターン定義（SKILL.md 分類基準 + lessons.md 実績より） ---
# key: 正規化後の canonical 名, value: @{ Keywords=マッチ語; Countermeasure=対策文 }
$patternDefs = @(
    @{ Name = "文字数不足"; Keywords = @("文字数不足", "字数不足"); Countermeasure = "「各メッセージは40〜44字で書くこと。合計2,000字未満なら非即死ルートのノードに行追加」" },
    @{ Name = "簡体字混入"; Keywords = @("簡体字", "热", "种", "谁", "间", "门", "危险度", "値付"); Countermeasure = "「日本語常用漢字のみ使用。簡体字（热/种/谁等）を一文字でも使ったら不合格」" },
    @{ Name = "話者名混入"; Keywords = @("話者名混入", "他作品話者", "他作品キャラ", "キャラ名混入"); Countermeasure = "「bible.mdの話者一覧のみ使用。他作品のキャラ名を絶対に使わない」" },
    @{ Name = "長文超過"; Keywords = @("長文超過", "45字超過", "45字超"); Countermeasure = "「全メッセージ行は45字以内。超えたら分割か削除」" },
    @{ Name = "タップ数超過"; Keywords = @("タップ数超過", "タップ超過", "即死タップ", "タップ数"); Countermeasure = "「startノードは4本まで。即死BADへの遷移先も含めて8タップ以内に収める」" },
    @{ Name = "ノード重複ID"; Keywords = @("ノード重複ID", "重複ID", "ID重複", "ノードID重複"); Countermeasure = "「リライト時に旧ノードが別ファイルに残っていないか必ず確認」" },
    @{ Name = "中国句読点混入"; Keywords = @("中国句読点", "，", "；", "句読点混入"); Countermeasure = "「句読点は「、」と「。」のみ使用。「，」は禁止」" },
    @{ Name = "CLEARエンドなし"; Keywords = @("CLEARエンドなし", "CLEARなし", "クリアエンドなし"); Countermeasure = "「e_clear01【CLEAR】ノードを必ず配置すること」" },
    @{ Name = "BADエンド不足"; Keywords = @("BADエンド不足", "BAD不足"); Countermeasure = "「BADエンドを2つ以上配置し、即死BADは8タップ以内に到達させる」" },
    @{ Name = "エンディング数が範囲外"; Keywords = @("エンディング数が範囲外", "エンディング数"); Countermeasure = "「エンディング数は3〜5個（うちBAD 2以上）を守ること」" },
    @{ Name = "破損パターン"; Keywords = @("破損パターン", "破損"); Countermeasure = "「arg_key/arg_value 等の破損パターンが残っていないか全文検索で確認」" },
    @{ Name = "ノードヘッダー消失"; Keywords = @("ノードヘッダー消失", "ヘッダー消失", "ヘッダ消失"); Countermeasure = "「編集で置換した場合、ヘッダー行（# ノード:）が消えていないか確認」" }
)

function ConvertTo-CanonicalPattern {
    param([string]$Raw)
    $t = $Raw.Trim()
    if (-not $t -or $t -eq "-" -or $t -eq "—" -or $t -match '^(合格|OK|ok|なし|なし.*|成功)$') { return $null }
    # 「合格」等を含む行は失敗ではないので除外（例: "合格 ✓"）
    if ($t -match '合格|✓|OK') { return $null }
    foreach ($def in $patternDefs) {
        foreach ($kw in $def.Keywords) {
            if ($t.Contains($kw)) { return $def.Name }
        }
    }
    # 既知語に該当しない場合は raw をそのまま返す（30字で切り詰め）
    if ($t.Length -gt 30) { $t = $t.Substring(0, 30) }
    return $t
}

function Get-Countermeasure {
    param([string]$Canonical)
    foreach ($def in $patternDefs) {
        if ($def.Name -eq $Canonical) { return $def.Countermeasure }
    }
    return "「要対策検討: $Canonical の再発防止策を明文化すること」"
}

# --- state.md 読み込み ---
try {
    $rawState = [System.IO.File]::ReadAllText($StatePath, [System.Text.Encoding]::UTF8)
} catch {
    Write-Output ("[ERROR] state.md の読み込みに失敗: {0}" -f $_.Exception.Message)
    exit 1
}
$lines = $rawState -split "`r?`n"

# --- 検証履歴テーブルの抽出 ---
$counts = @{}
$tableFound = $false
$headingIdx = -1

for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*#{1,6}\s*.*検証履歴') { $headingIdx = $i; break }
}
# 見出しが無い場合は全体を走査対象とする
$searchStart = 0
if ($headingIdx -ge 0) { $searchStart = $headingIdx }

# テーブル検出: ヘッダ行(|...|) + 区切り行(|---|---|) の組み合わせを探す
for ($i = $searchStart; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    if ($line -match '^\s*\|.*\|\s*$') {
        # 区切り行を次行に期待
        if (($i + 1) -lt $lines.Count -and $lines[$i + 1] -match '^\s*\|[\s\-\|:]+\|\s*$') {
            $headerCells = @($line -split '\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
            # 失敗パターン列のインデックスを決定（優先度: 失敗パターン > パターン/失敗 > 原因/理由/内容 > 結果/不合格/NG）
            $failIdx = -1
            for ($c = 0; $c -lt $headerCells.Count; $c++) {
                if ($headerCells[$c] -match '失敗パターン') { $failIdx = $c; break }
            }
            if ($failIdx -eq -1) {
                for ($c = $headerCells.Count - 1; $c -ge 0; $c--) {
                    if ($headerCells[$c] -match 'パターン|失敗') { $failIdx = $c; break }
                }
            }
            if ($failIdx -eq -1) {
                for ($c = $headerCells.Count - 1; $c -ge 0; $c--) {
                    if ($headerCells[$c] -match '原因|理由|内容') { $failIdx = $c; break }
                }
            }
            if ($failIdx -eq -1) {
                for ($c = $headerCells.Count - 1; $c -ge 0; $c--) {
                    if ($headerCells[$c] -match '不合格|NG') { $failIdx = $c; break }
                }
            }
            # 「結果」列は汎用的すぎるため最後の手段とする（失敗パターン列が無い場合のみ）
            # 「結果」が唯一の候補でも、右端がより具体的なら右端を優先するため最終列フォールバックを優先
            if ($failIdx -eq -1) {
                # 最終列を失敗パターン列とみなす（1列なら0）
                $failIdx = $headerCells.Count - 1
            } elseif ($headerCells[$failIdx] -match '^(結果|不合格|NG)$') {
                # 「結果」等の汎用列しか見つからない場合、最終列が別名（失敗パターン）なら最終列を優先
                # ヘッダが「結果」を含みつつ最終列がより具体的なケースを救済
                $lastCell = $headerCells[$headerCells.Count - 1]
                if ($lastCell -notmatch '^(結果|不合格|NG)$' -and $headerCells.Count -gt 1) {
                    # 汎用列と最終列が異なるなら、最終列にフォールバックするか判定
                    # ただし既にパターン系が見つかっていればそのまま
                    if ($headerCells[$failIdx] -match '結果' -and $lastCell -match '失敗|パターン|原因|理由|内容') {
                        $failIdx = $headerCells.Count - 1
                    }
                }
            }
            # データ行を走査
            $dataRows = 0
            for ($r = $i + 2; $r -lt $lines.Count; $r++) {
                $dline = $lines[$r]
                if ($dline -notmatch '^\s*\|.*\|\s*$') { break }
                $cells = @($dline -split '\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
                # 列数がヘッダと一致しない行はスキップ
                if ($cells.Count -eq 0) { continue }
                # failIdx が範囲外なら最終列にフォールバック
                $idx = $failIdx
                if ($idx -ge $cells.Count) { $idx = $cells.Count - 1 }
                $rawCell = $cells[$idx]
                # 空セルはスキップ
                if ([string]::IsNullOrWhiteSpace($rawCell) -or $rawCell -match '^\s*[-—]\s*$') { continue }
                $dataRows++
                # セル内に複数パターンが含まれる場合を分割（、,，/ 等）
                # ただし "×数字" はカウント表現なので除去してから分割
                $cellNorm = $rawCell -replace '×\d+', ''
                $cellNorm = $cellNorm -replace 'x\d+', ''
                $parts = @($cellNorm -split '[、,，/／;；\n]+' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
                if ($parts.Count -eq 0) { $parts = @($rawCell) }
                foreach ($part in $parts) {
                    $canon = ConvertTo-CanonicalPattern -Raw $part
                    if ($null -ne $canon) {
                        if (-not $counts.ContainsKey($canon)) { $counts[$canon] = 0 }
                        $counts[$canon]++
                    }
                }
            }
            if ($dataRows -gt 0) { $tableFound = $true }
            # 最初に見つかった検証履歴テーブルだけを採用（複数ある場合は見出し直後のもの）
            if ($tableFound) { break }
        }
    }
}

# フォールバック: テーブルが見つからない / 集計ゼロの場合は本文全体から既知パターンを正規表現でカウント
if (-not $tableFound -or $counts.Count -eq 0) {
    $fallbackCounts = @{}
    foreach ($def in $patternDefs) {
        # キーワードを長い順に並べ、1つの正規表現にまとめて重複カウントを防ぐ（例: 文字数不足 と 字数不足 の重複）
        $sortedKws = @($def.Keywords | Sort-Object -Property Length -Descending)
        $escapedKws = @($sortedKws | ForEach-Object { [regex]::Escape($_) })
        $combinedRe = '(' + ($escapedKws -join '|') + ')'
        $m = [regex]::Matches($rawState, $combinedRe)
        $total = $m.Count
        if ($total -gt 0) {
            $fallbackCounts[$def.Name] = $total
        }
    }
    # フォールバックがヒットした場合のみ採用（テーブル由来がゼロのとき）
    if ($fallbackCounts.Count -gt 0 -and $counts.Count -eq 0) {
        $counts = $fallbackCounts
        Write-Output "[INFO] 検証履歴テーブルが見つからないため本文キーワードスキャンで集計しました"
    } elseif ($counts.Count -eq 0) {
        Write-Output "[INFO] 検証履歴から失敗パターンを抽出できませんでした（合格のみ または テーブルなし）"
    }
}

if ($counts.Count -eq 0) {
    Write-Output "[OK] 集計対象の失敗パターンなし — lessons の更新はスキップします"
    exit 0
}

# --- ランキング化（回数降順、同数は名前昇順） ---
$ranked = @($counts.GetEnumerator() | Sort-Object -Property @{Expression = { $_.Value }; Descending = $true }, @{Expression = { $_.Key }; Descending = $false })

Write-Output "=== 失敗パターン集計 ==="
Write-Output ("state: {0}" -f (Resolve-Path -LiteralPath $StatePath).Path)
$rankNum = 0
foreach ($kv in $ranked) {
    $rankNum++
    Write-Output ("{0}. {1} — {2}回" -f $rankNum, $kv.Key, $kv.Value)
}
Write-Output ""

# --- lessons.md の更新 ---
$lessonsDir = Split-Path -Parent $LessonsPath
if ($lessonsDir -and -not (Test-Path -LiteralPath $lessonsDir)) {
    New-Item -ItemType Directory -Path $lessonsDir -Force | Out-Null
}

$existingLessons = ""
$hasExisting = Test-Path -LiteralPath $LessonsPath
if ($hasExisting) {
    try {
        $existingLessons = [System.IO.File]::ReadAllText($LessonsPath, [System.Text.Encoding]::UTF8)
    } catch {
        $existingLessons = ""
    }
}

# 既存 lessons から対策文を可能なら引き継ぐ（手動で磨かれた対策を保持）
$existingMeasures = @{}
if ($existingLessons) {
    $lessonLines = $existingLessons -split "`r?`n"
    $inRankTable = $false
    $rankHeaderIdx = -1
    for ($i = 0; $i -lt $lessonLines.Count; $i++) {
        if ($lessonLines[$i] -match '頻出ランキング|ランキング') { $rankHeaderIdx = $i }
    }
    if ($rankHeaderIdx -ge 0) {
        for ($i = $rankHeaderIdx; $i -lt $lessonLines.Count; $i++) {
            if ($lessonLines[$i] -match '^\s*\|.*失敗パターン.*\|\s*$') {
                # ヘッダの次が区切り行
                $inRankTable = $true
                continue
            }
            if ($inRankTable) {
                if ($lessonLines[$i] -match '^\s*\|[\s\-\|:]+\|\s*$') { continue }
                if ($lessonLines[$i] -match '^\s*\|.*\|\s*$') {
                    $cells = @($lessonLines[$i] -split '\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
                    # 期待: # | 失敗パターン | 発生回数 | 対策
                    if ($cells.Count -ge 4) {
                        $pName = $cells[1].Trim() -replace '（.*$', ''  # 「簡体字混入（...）」→「簡体字混入」
                        $pName = $pName.Trim()
                        $measure = $cells[3]
                        if ($pName -and $measure) { $existingMeasures[$pName] = $measure }
                    } elseif ($cells.Count -ge 3) {
                        # 3列形式: パターン | 回数 | 対策
                        $pName = $cells[0].Trim() -replace '（.*$', ''
                        $pName = $pName.Trim()
                        $measure = $cells[2]
                        if ($pName -and $measure) { $existingMeasures[$pName] = $measure }
                    }
                } else {
                    if ($inRankTable) { break }
                }
            }
        }
    }
}

# 新ランキングテーブルの生成
$newTableLines = @()
$newTableLines += "| # | 失敗パターン | 発生回数 | 対策（サブエージェントに伝える文言） |"
$newTableLines += "|---|---|---|---|"
$idx = 0
foreach ($kv in $ranked) {
    $idx++
    $pName = $kv.Key
    $cnt = $kv.Value
    $measure = $null
    if ($existingMeasures.ContainsKey($pName)) {
        $measure = $existingMeasures[$pName]
    } else {
        $measure = Get-Countermeasure -Canonical $pName
    }
    # パイプ文字をエスケープ
    $measureEsc = $measure -replace '\|', '｜'
    $pNameEsc = $pName -replace '\|', '｜'
    $newTableLines += ("| {0} | {1} | {2}回 | {3} |" -f $idx, $pNameEsc, $cnt, $measureEsc)
}

# lessons.md 本文の組み立て
$newLessonsContent = ""
if (-not $hasExisting -or [string]::IsNullOrWhiteSpace($existingLessons)) {
    $newLessonsContent = @"
# 失敗パターン集（自動更新）

※ 執筆サブエージェントを起動する前に、本ファイルを読み、頻出順にソートされた失敗対策をプロンプト末尾に注入すること。作品完成後は state.md の検証履歴から新たな失敗を抽出して本ファイルを更新すること。

---

## 頻出ランキング

$($newTableLines -join "`r`n")

---

## 作品別 検証ループ回数履歴

| 作品 | ループ数 | 主な失敗 |
|------|----------|----------|
| (未記録) | - | - |

## 改善トレンド

- 平均検証ループ数: (自動集計前)
- 最頻失敗: $($ranked[0].Key)（$($ranked[0].Value)回）

"@
} else {
    # 既存ファイルのランキングテーブルを差し替え
    $lessonLines = $existingLessons -split "`r?`n"
    $outLines = New-Object System.Collections.Generic.List[string]
    $rankHeadingIdx = -1
    $tableStartIdx = -1
    $tableEndIdx = -1

    for ($i = 0; $i -lt $lessonLines.Count; $i++) {
        if ($lessonLines[$i] -match '^\s*##\s*頻出ランキング') { $rankHeadingIdx = $i; break }
    }
    if ($rankHeadingIdx -ge 0) {
        for ($i = $rankHeadingIdx; $i -lt $lessonLines.Count; $i++) {
            if ($lessonLines[$i] -match '^\s*\|.*失敗パターン.*\|\s*$') { $tableStartIdx = $i; break }
        }
    }
    # 別表記（ランキングが無いがテーブルだけある場合）
    if ($tableStartIdx -eq -1) {
        for ($i = 0; $i -lt $lessonLines.Count; $i++) {
            if ($lessonLines[$i] -match '^\s*\|.*失敗パターン.*\|\s*$') { $tableStartIdx = $i; break }
        }
    }

    if ($tableStartIdx -ge 0) {
        $tableEndIdx = $tableStartIdx
        for ($j = $tableStartIdx; $j -lt $lessonLines.Count; $j++) {
            if ($lessonLines[$j] -match '^\s*\|.*\|\s*$') { $tableEndIdx = $j }
            elseif ($j -gt $tableStartIdx -and $lessonLines[$j] -match '^\s*\|[\s\-\|:]+\|\s*$') { $tableEndIdx = $j }
            else {
                if ($j -gt $tableStartIdx + 1) { break }
            }
        }
        # ヘッダ + 区切り + データ行までをテーブル範囲とする
        # tableEndIdx をデータ行の最終行まで進める
        $actualEnd = $tableEndIdx
        for ($j = $tableEndIdx + 1; $j -lt $lessonLines.Count; $j++) {
            if ($lessonLines[$j] -match '^\s*\|.*\|\s*$') { $actualEnd = $j } else { break }
        }
        $tableEndIdx = $actualEnd

        for ($i = 0; $i -lt $tableStartIdx; $i++) { $outLines.Add($lessonLines[$i]) }
        foreach ($nl in $newTableLines) { $outLines.Add($nl) }
        for ($i = $tableEndIdx + 1; $i -lt $lessonLines.Count; $i++) { $outLines.Add($lessonLines[$i]) }
        $newLessonsContent = ($outLines -join "`r`n")
    } else {
        # テーブルが見つからない場合は末尾に追記
        $existingTrimmed = $existingLessons.TrimEnd()
        $newLessonsContent = $existingTrimmed + "`r`n`r`n## 頻出ランキング（自動更新）`r`n`r`n" + ($newTableLines -join "`r`n") + "`r`n"
    }
}

# BOM 付き UTF-8 で書き出し（PowerShell 5.1 対応）
$utf8Bom = New-Object System.Text.UTF8Encoding($true)
[System.IO.File]::WriteAllText($LessonsPath, $newLessonsContent, $utf8Bom)

Write-Output ("[OK] lessons 更新: {0} （{1}パターン）" -f (Resolve-Path -LiteralPath $LessonsPath).Path, $ranked.Count)
Write-Output ""
Write-Output "次回サブエージェント起動時に以下の対策をプロンプトへ自動注入してください:"
Write-Output "⚠️ 過去作品で多発した失敗パターン（必ず回避すること）:"
$injectIdx = 0
foreach ($kv in $ranked | Select-Object -First 5) {
    $injectIdx++
    $measure = if ($existingMeasures.ContainsKey($kv.Key)) { $existingMeasures[$kv.Key] } else { Get-Countermeasure -Canonical $kv.Key }
    Write-Output ("{0}. {1}（{2}回発生）→ {3}" -f $injectIdx, $kv.Key, $kv.Value, $measure)
}

exit 0
