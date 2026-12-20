# ConvertTo-ScenarioJson.ps1
# scenarios/*.md を解析し React 用の game_data.json を書き出す。
# .md が正本。JSON は生成物なので手作業で編集しないこと。
# 使い方例:
#   powershell.exe -ExecutionPolicy Bypass -File "_スクリプト\ConvertTo-ScenarioJson.ps1" `
#     -ProjectPath "{作品名}\シナリオプロジェクト"

param(
    [Parameter(Mandatory = $true)][string]$ProjectPath,
    [string]$OutFile = ''
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Import-Module (Join-Path $PSScriptRoot 'ScenarioLib.psm1') -Force

$model = Get-ScenarioModel -ProjectPath $ProjectPath
$graph = Test-ScenarioGraph -Model $model
if ($model.Fail.Count -gt 0) {
    Write-Output ("形式エラーがあるため書き出しを中止しました（{0}件）。Test-ScenarioQuality.ps1 で確認してください:" -f $model.Fail.Count)
    $model.Fail | ForEach-Object { Write-Output ("  - " + $_) }
    exit 1
}

# タイトル取得（完成報告.md の「タイトル：」行から。なければ作品フォルダ名）
$title = Split-Path (Split-Path (Resolve-Path $ProjectPath).Path) -Leaf
$report = Join-Path $ProjectPath '完成報告.md'
if (Test-Path $report) {
    $txt = [IO.File]::ReadAllText($report, [Text.Encoding]::UTF8)
    if ($txt -match '-\s*タイトル\s*：\s*(\S[^\r\n]*)') { $title = $Matches[1].Trim() }
}

$json = Export-ScenarioJsonText -Model $model -Title $title

if ([string]::IsNullOrEmpty($OutFile)) {
    $OutFile = Join-Path $ProjectPath 'game_data.json'
}
[IO.File]::WriteAllText($OutFile, $json, (New-Object Text.UTF8Encoding($false)))

$s = $model.Stats
Write-Output ("書き出し完了: {0}" -f $OutFile)
Write-Output ("ノード {0}／メッセージ {1}本／{2:N0}字／タイトル「{3}」" -f $s.TotalNodes, $s.TotalMessages, $s.TotalMsgChars, $title)
exit 0
