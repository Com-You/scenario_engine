<#
.SYNOPSIS
  docs/loop/cost/runs/*.json を埋め込んで viewer.html を生成する
.DESCRIPTION
  maps と同型: file:// でも一覧できるよう外部 fetch せず HTML に埋め込む。
  正本は runs/*.json。viewer.html は生成物（手編集しない）。
.PARAMETER ProjectDir
  リポジトリ／プロジェクトルート。省略時は本スクリプト位置から推定。
.EXAMPLE
  powershell -File tools/agent/build-loop-cost-viewer.ps1
#>
param(
    [string]$ProjectDir = ""
)

$ErrorActionPreference = "Stop"

if (-not $ProjectDir) {
    # 既定は CWD。skill 配下への正本移動後も $PSScriptRoot 基準では解決できないため、
    # CWD が loop-cost プロジェクトでなければ従来の親ディレクトリ推定にフォールバックする。
    $here = (Get-Location).Path
    if (Test-Path -LiteralPath (Join-Path $here (Join-Path "docs" (Join-Path "loop" "cost")))) {
        $ProjectDir = $here
    } else {
        $ProjectDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    }
}
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path

$costDir = Join-Path $ProjectDir "docs\loop\cost"
$runsDir = Join-Path $costDir "runs"
$templatePath = Join-Path $costDir "viewer.template.html"
$htmlPath = Join-Path $costDir "viewer.html"

if (-not (Test-Path -LiteralPath $templatePath)) {
    throw "Missing template: $templatePath"
}
if (-not (Test-Path -LiteralPath $runsDir)) {
    New-Item -ItemType Directory -Path $runsDir -Force | Out-Null
}

$utf8NoBom = New-Object System.Text.UTF8Encoding $false

$entryList = New-Object System.Collections.ArrayList
$files = @(Get-ChildItem -LiteralPath $runsDir -Filter "*.json" -File -ErrorAction SilentlyContinue | Sort-Object Name)
foreach ($f in $files) {
    $raw = [System.IO.File]::ReadAllText($f.FullName, $utf8NoBom)
    if ($raw -match '(?i)</\s*script') {
        throw "Run JSON must not contain </script> (breaks HTML embed): $($f.Name)"
    }
    try {
        $data = $raw | ConvertFrom-Json
    } catch {
        throw "Invalid JSON: $($f.Name) — $($_.Exception.Message)"
    }
    if (-not $data.schema -or [string]$data.schema -ne "loop-cost/v1") {
        throw "schema must be loop-cost/v1: $($f.Name)"
    }
    [void]$entryList.Add([pscustomobject]@{
            file = $f.Name
            data = $data
        })
}

$count = $entryList.Count
if ($count -eq 0) {
    $bundleJson = "[]"
} else {
    $bundleJson = ConvertTo-Json -InputObject @($entryList.ToArray()) -Depth 100
    if ($null -eq $bundleJson) { $bundleJson = "[]" }
    if ($count -eq 1 -and $bundleJson -notmatch '^\s*\[') {
        $bundleJson = "[$bundleJson]"
    }
}

$template = [System.IO.File]::ReadAllText($templatePath, $utf8NoBom)
$placeholder = "/*__LOOP_COST_RUNS_JSON__*/"
if ($template.IndexOf($placeholder) -lt 0) {
    throw "Template missing $placeholder"
}
$html = $template.Replace($placeholder, $bundleJson)
[System.IO.File]::WriteAllText($htmlPath, $html, $utf8NoBom)

Write-Host "Wrote: $htmlPath"
Write-Host "runs=$count"
