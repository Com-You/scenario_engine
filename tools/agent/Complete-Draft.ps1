# Complete-Draft.ps1
# 稿アーカイブ作成：結合原稿生成＋作業フォルダのスナップショットコピー＋ハッシュ照合
# ※本文の書き換えは一切行わない（読み取りとコピーのみ）
# 使い方例:
#   powershell.exe -ExecutionPolicy Bypass -File "_スクリプト\Complete-Draft.ps1" `
#     -ProjectPath "{作品名}\小説プロジェクト" -Title "{作品名}" -DraftNumber 6 `
#     -InfoLine "ジャンル：○○／全15章／約83,000字"

param(
    [Parameter(Mandatory=$true)][string]$ProjectPath,
    [Parameter(Mandatory=$true)][string]$Title,
    [Parameter(Mandatory=$true)][int]$DraftNumber,
    [string]$InfoLine = "",
    [string]$CatchCopy = "",
    # アーカイブフォルダの親。未指定なら作業フォルダの親（＝作品フォルダ）
    [string]$ArchiveParent = ""
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Convert-ToKanjiNumber {
    param([int]$n)
    $digits = @("","一","二","三","四","五","六","七","八","九")
    if ($n -le 0) { return [string]$n }
    if ($n -lt 10) { return $digits[$n] }
    if ($n -eq 10) { return "十" }
    if ($n -lt 20) { return "十" + $digits[$n % 10] }
    $tens = [Math]::Floor($n / 10); $ones = $n % 10
    $s = $digits[$tens] + "十"
    if ($ones -gt 0) { $s += $digits[$ones] }
    return $s
}

if (-not (Test-Path $ProjectPath)) {
    Write-Output ("ERROR: プロジェクトが見つかりません: {0}" -f $ProjectPath)
    exit 1
}

$kanji = Convert-ToKanjiNumber $DraftNumber
$draftName = "{0}_第{1}稿" -f $Title, $kanji

if ($ArchiveParent -eq "") {
    $ArchiveParent = Split-Path (Resolve-Path $ProjectPath).Path -Parent
}
$archiveDir = Join-Path $ArchiveParent $draftName

Write-Output "=== 稿アーカイブ作成 ==="
Write-Output ("作品: {0} ／ 第{1}稿" -f $Title, $kanji)
Write-Output ("アーカイブ先: {0}" -f $archiveDir)
Write-Output ""

# --- [1] 結合原稿の生成 ---
New-Item -ItemType Directory -Path $archiveDir -Force | Out-Null
$chaptersDir = Join-Path $ProjectPath 'chapters'
$chapterFiles = Get-ChildItem $chaptersDir -Filter 'ch*.md' | Sort-Object Name
if ($chapterFiles.Count -eq 0) {
    Write-Output "ERROR: 章ファイルがありません"
    exit 1
}

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("# $Title")
[void]$sb.AppendLine("")
if ($InfoLine -ne "") { [void]$sb.AppendLine($InfoLine); [void]$sb.AppendLine("") }
if ($CatchCopy -ne "") { [void]$sb.AppendLine($CatchCopy); [void]$sb.AppendLine("") }
[void]$sb.AppendLine("---")
[void]$sb.AppendLine("")
$last = $chapterFiles.Count
$idx = 0
foreach ($f in $chapterFiles) {
    $idx++
    $content = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8)
    [void]$sb.Append($content.TrimEnd())
    [void]$sb.AppendLine("")
    [void]$sb.AppendLine("")
    if ($idx -lt $last) { [void]$sb.AppendLine("---"); [void]$sb.AppendLine("") }
}
$outFile = Join-Path $archiveDir ($draftName + ".md")
[IO.File]::WriteAllText($outFile, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
$written = [IO.File]::ReadAllText($outFile, [Text.Encoding]::UTF8)
Write-Output ("[1] 結合原稿生成: {0}（{1:N0}字）" -f (Split-Path $outFile -Leaf), $written.Length)
Write-Output ("    章数: {0}" -f ([regex]::Matches($written, '(?m)^# 第.+章')).Count)

# --- [2] スナップショットコピー ---
$snapDir = Join-Path $archiveDir '小説プロジェクト'
if (Test-Path $snapDir) { Remove-Item $snapDir -Recurse -Force }
Copy-Item $ProjectPath $snapDir -Recurse -Force
Write-Output "[2] スナップショットコピー: 完了"

# --- [3] ハッシュ照合 ---
$mismatch = 0
foreach ($f in $chapterFiles) {
    $rel = $f.FullName.Substring((Resolve-Path $ProjectPath).Path.Length).TrimStart('\')
    $a = Get-FileHash (Join-Path (Resolve-Path $ProjectPath).Path $rel)
    $b = Get-FileHash (Join-Path $snapDir $rel)
    if ($a.Hash -ne $b.Hash) { $mismatch++; Write-Output ("    不一致: {0}" -f $rel) }
}
if ($mismatch -eq 0) {
    Write-Output "[3] ハッシュ照合: 全ファイル一致"
} else {
    Write-Output ("[3] ハッシュ照合: 不一致 {0}件 → 失敗" -f $mismatch)
    exit 1
}

Write-Output ""
Write-Output "判定: アーカイブ完了 ✓"
exit 0
