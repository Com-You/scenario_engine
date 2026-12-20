# Test-ScenarioQuality.ps1
# シナリオプロジェクトの品質検証（読み取り専用・文字数・リンク整合・エンディング数・形式）
# 使い方例:
#   powershell.exe -ExecutionPolicy Bypass -File "_スクリプト\Test-ScenarioQuality.ps1" `
#     -ProjectPath "{作品名}\シナリオプロジェクト"

param(
    [Parameter(Mandatory = $true)][string]$ProjectPath,
    [int]$MinTotalChars = 2000,
    [int]$MaxTotalChars = 3000,
    [int]$MinEndings = 3,
    [int]$MaxEndings = 5,
    [int]$MinBadEndings = 2,
    [string[]]$ForbiddenWords = @(),
    [string[]]$CorruptionPatterns = @("arg_key", "arg_value", "<ac7a3bd", "b88a6f17")
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Import-Module (Join-Path $PSScriptRoot 'ScenarioLib.psm1') -Force
Import-Module (Join-Path $PSScriptRoot 'ProofreadPatterns.psm1') -Force

$failItems = New-Object System.Collections.Generic.List[string]
$warnItems = New-Object System.Collections.Generic.List[string]

Write-Output "=== シナリオ品質検証 ==="
try {
    $model = Get-ScenarioModel -ProjectPath $ProjectPath
} catch {
    Write-Output ("ERROR: {0}" -f $_.Exception.Message)
    exit 1
}
Write-Output ("対象: {0}" -f (Resolve-Path $ProjectPath).Path)
Write-Output ""

$s = $model.Stats

# グラフ検証を先に実行（Fail/Warn を model に集約させてから表示する）
$g = Test-ScenarioGraph -Model $model

# --- [1] 規模サマリ ---
Write-Output ("[1] 規模: ファイル {0} / ノード {1} / メッセージ {2}本 / エンディング {3}（BAD {4}・CLEAR {5}・TRUE {6}）" -f `
        $s.TotalFiles, $s.TotalNodes, $s.TotalMessages, $s.Endings, $s.BadEndings, $s.ClearEndings, $s.TrueEndings)
Write-Output ""

# --- [2] 文字数（UTF-8明示で実測・メッセージ本文のみ） ---
Write-Output ("[2] 文字数: メッセージ合計 {0:N0}字（基準 {1:N0}〜{2:N0}字）" -f $s.TotalMsgChars, $MinTotalChars, $MaxTotalChars)
if ($s.TotalMsgChars -lt $MinTotalChars) {
    Write-Output ("    → NG（不足 {0:N0}字）" -f ($MinTotalChars - $s.TotalMsgChars))
    $failItems.Add("文字数不足")
} elseif ($s.TotalMsgChars -gt $MaxTotalChars) {
    Write-Output "    → WARN（目標上限超過。第一作はミニサイズ維持を推奨）"
    $warnItems.Add("文字数超過")
} else {
    Write-Output "    → OK"
}
Write-Output ""

# --- [3] エンディング数 ---
Write-Output ("[3] エンディング数: {0}（基準 {1}〜{2}、うちBAD {3}以上）" -f $s.Endings, $MinEndings, $MaxEndings, $MinBadEndings)
if ($s.Endings -lt $MinEndings -or $s.Endings -gt $MaxEndings) {
    Write-Output "    → NG"; $failItems.Add("エンディング数が範囲外")
} else { Write-Output "    → OK" }
if ($s.BadEndings -lt $MinBadEndings) {
    Write-Output "    → NG: BADエンド不足（即死BADでリトライループを作る）"; $failItems.Add("BADエンド不足")
}
if ($s.ClearEndings -eq 0) {
    Write-Output "    → NG: CLEARエンドなし"; $failItems.Add("CLEARエンドなし")
}
Write-Output ""

# --- [4] 形式チェック（パーサの指摘） ---
if ($model.Fail.Count -gt 0) {
    foreach ($m in $model.Fail) { Write-Output ("[4] 形式NG: {0}" -f $m); $failItems.Add($m) }
} else {
    Write-Output "[4] 形式チェック → クリア"
}

# --- [5] グラフ整合（start存在・リンク先実在・到達性・終端・ED必須項目） ---
foreach ($m in $g.Routes.InstantDeaths | Sort-Object Taps) {
    Write-Output ("[5] 即死ルート: {0} まで {1}タップ" -f $m.Id, $m.Taps)
}
if ($null -ne $g.Routes.ShortestClear) {
    Write-Output ("[5] 最短クリア: {0} まで {1}タップ" -f $g.Routes.ShortestClear.Id, $g.Routes.ShortestClear.Taps)
}
if ($model.Warn.Count -gt 0) {
    foreach ($m in $model.Warn) { Write-Output ("[5] WARN: {0}" -f $m); $warnItems.Add($m) }
}
Write-Output ""

# --- [6] 破損パターン・簡体字・禁止語スキャン ---
$scanHits = 0
$simplifiedChars = (Get-SimplifiedCharPattern).Re
foreach ($f in $model.Files) {
    $c = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
    foreach ($p in $CorruptionPatterns) {
        if ($c.Contains($p)) {
            Write-Output ("[6] 破損パターン検出!: {0} ← {1}" -f $f.Name, $p)
            $failItems.Add("破損パターン: $p"); $scanHits++
        }
    }
    # --- 簡体字自動スキャン ---
    foreach ($m2 in [regex]::Matches($c, $simplifiedChars)) {
        Write-Output ("[6] 簡体字検出: {0} ← 「{1}」" -f $f.Name, $m2.Value)
        $failItems.Add("簡体字混入: $($m2.Value) ($($f.Name))"); $scanHits++
    }
}
if ($scanHits -eq 0) { Write-Output "[6] 破損・簡体字スキャン → クリア" }
if ($ForbiddenWords.Count -gt 0) {
    $wordHits = 0
    foreach ($w in $ForbiddenWords) {
        foreach ($f in $model.Files) {
            if ([regex]::IsMatch([IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8), $w)) {
                Write-Output ("[6] 禁止語検出: {0} ← {1}" -f $f.Name, $w)
                $failItems.Add("禁止語: $w"); $wordHits++
            }
        }
    }
    if ($wordHits -eq 0) { Write-Output "[6] 禁止語照合 → クリア" }
} else {
    Write-Output "[6] 禁止語照合 → 指定なし（スキップ）"
}
Write-Output ""

# --- 判定 ---
if ($warnItems.Count -gt 0) {
    Write-Output ("警告: {0}項目" -f $warnItems.Count)
    $warnItems | ForEach-Object { Write-Output ("  ! " + $_) }
}
if ($failItems.Count -eq 0) {
    Write-Output "判定: 合格 ✓"
    exit 0
} else {
    Write-Output ("判定: 不合格 ✗（{0}項目）" -f $failItems.Count)
    exit 1
}
