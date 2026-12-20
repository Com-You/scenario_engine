# Test-NovelQuality.ps1
# 小説プロジェクトの品質検証（読み取り専用・破損パターン・文字数・固有名詞）
# 使い方例:
#   powershell.exe -ExecutionPolicy Bypass -File "_スクリプト\Test-NovelQuality.ps1" `
#     -ProjectPath "{作品名}\小説プロジェクト" -ExpectedChapters 15 -MinTotalChars 80000 `
#     -ForbiddenWords @("旧キャラ名","誤記")

param(
    [Parameter(Mandatory=$true)][string]$ProjectPath,
    [int]$ExpectedChapters = 15,
    [int]$MinTotalChars = 80000,
    [string[]]$ForbiddenWords = @(),
    [string[]]$CorruptionPatterns = @("arg_key","arg_value","<ac7a3bd","b88a6f17")
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$chaptersDir = Join-Path $ProjectPath 'chapters'
if (-not (Test-Path $chaptersDir)) {
    Write-Output ("ERROR: chapters フォルダが見つかりません: {0}" -f $chaptersDir)
    exit 1
}

$failItems = New-Object System.Collections.Generic.List[string]
$warnItems = New-Object System.Collections.Generic.List[string]

Write-Output "=== 小説品質検証 ==="
Write-Output ("対象: {0}" -f (Resolve-Path $ProjectPath).Path)
Write-Output ""

# --- [1] 章数 ---
$chapterFiles = Get-ChildItem $chaptersDir -Filter 'ch*.md' | Sort-Object Name
$chapterCount = $chapterFiles.Count
if ($chapterCount -eq $ExpectedChapters) {
    Write-Output ("[1] 章数: {0} / 期待値 {1} → OK" -f $chapterCount, $ExpectedChapters)
} else {
    Write-Output ("[1] 章数: {0} / 期待値 {1} → NG" -f $chapterCount, $ExpectedChapters)
    $failItems.Add("章数不一致")
}

# --- [2] 文字数（UTF-8明示で実測）---
$total = 0
foreach ($f in $chapterFiles) {
    $n = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8).Length
    $total += $n
}
if ($total -ge $MinTotalChars) {
    Write-Output ("[2] 文字数: 合計 {0:N0}字（基準 {1:N0}字以上）→ OK" -f $total, $MinTotalChars)
} else {
    Write-Output ("[2] 文字数: 合計 {0:N0}字（基準 {1:N0}字以上）→ NG（不足 {2:N0}字）" -f $total, $MinTotalChars, ($MinTotalChars - $total))
    $failItems.Add("文字数不足")
}

# --- [3] 章ごとの文字数 ---
foreach ($f in $chapterFiles) {
    $n = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8).Length
    Write-Output ("    {0}: {1:N0}字" -f $f.Name, $n)
}
Write-Output ""

# --- [4] 破損・マークアップ混入スキャン ---
$scanHits = 0
foreach ($f in $chapterFiles) {
    $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
    foreach ($p in $CorruptionPatterns) {
        if ($c.Contains($p)) {
            Write-Output ("[4] 破損パターン検出!: {0} ← {1}" -f $f.Name, $p)
            $failItems.Add("破損パターン: $p")
            $scanHits++
        }
    }
    # Markdown強調記法の残骸（本文に不要）
    if ([regex]::IsMatch($c, '\*\*')) {
        Write-Output ("[4] Markdown記法残骸: {0} ← **" -f $f.Name)
        $failItems.Add("**残骸")
        $scanHits++
    }
    # 不明なタグ様断片（<xxx> 形式。本文では使用しない）
    foreach ($m in [regex]::Matches($c, '<[a-zA-Z][a-zA-Z0-9_/]{3,}>')) {
        Write-Output ("[4] タグ様断片検出: {0} ← {1}" -f $f.Name, $m.Value)
        $failItems.Add("タグ様断片")
        $scanHits++
    }
}
if ($scanHits -eq 0) {
    Write-Output "[4] 破損・マークアップ混入スキャン → クリア"
}
Write-Output ""

# --- [5] 禁止語（固有名詞の誤記・旧名）照合 ---
if ($ForbiddenWords.Count -gt 0) {
    $wordHits = 0
    foreach ($w in $ForbiddenWords) {
        foreach ($f in $chapterFiles) {
            $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
            if ($c.Contains($w)) {
                Write-Output ("[5] 禁止語検出: {0} ← {1}" -f $f.Name, $w)
                $failItems.Add("禁止語: $w")
                $wordHits++
            }
        }
    }
    if ($wordHits -eq 0) {
        Write-Output "[5] 禁止語照合 → クリア"
    }
} else {
    Write-Output "[5] 禁止語照合 → 指定なし（スキップ）"
}
Write-Output ""

# --- 判定 ---
if ($failItems.Count -eq 0) {
    Write-Output "判定: 合格 ✓"
    exit 0
} else {
    Write-Output ("判定: 不合格 ✗（{0}項目）" -f $failItems.Count)
    $failItems | ForEach-Object { Write-Output ("  - " + $_) }
    exit 1
}
