<#
.SYNOPSIS
  test-entry.ps1 - Runner の統合テスト（設定駆動・exit code・coverage・決定性）。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  作業領域は $env:TEMP に作り、終了時に削除する。外部ツールは使わず heuristic のみ。
  -Init / 不正設定 / パス封じ込めは CLI 実測（docs/loop/complexity-check-iterations.md）と
  各モジュールの単体テストで担保する。
#>
$ErrorActionPreference = 'Stop'

$script:cases = 0
$script:fail = 0

function Assert-Eq($name, $got, $want) {
    $script:cases++
    if ("$got" -ceq "$want") { "PASS: $name" }
    else { $script:fail++; "FAIL: $name (got=[$got] want=[$want])" }
}

function Assert-True($name, $condition, $detail) {
    $script:cases++
    if ($condition) { "PASS: $name" }
    else { $script:fail++; "FAIL: $name ($detail)" }
}

function Assert-Contains($name, $text, $pattern) {
    $script:cases++
    if ("$text" -like "*$pattern*") { "PASS: $name" }
    else { $script:fail++; "FAIL: $name (missing [$pattern])" }
}

function Test-HasCarriageReturn {
    param([string]$Path)
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    foreach ($b in $bytes) { if ($b -eq 13) { return $true } }
    return $false
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Resolve-Path -LiteralPath (Join-Path $here '../scripts/lib/Runner.psm1')).Path -Force -DisableNameChecking

function New-EntryWorkspace {
    $path = Join-Path ([System.IO.Path]::GetTempPath()) ('complexity-entry-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $path | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $path 'docs') | Out-Null
    New-Item -ItemType Directory -Path (Join-Path $path 'src') | Out-Null
    return $path
}

function Write-EntryFixture {
    param([string]$Workspace, [int]$Branches)
    $lines = @('function Branchy {', '    param($a)')
    for ($i = 0; $i -lt $Branches; $i++) { $lines += ('    if ($a) {') }
    $lines += '    "x"'
    for ($i = 0; $i -lt $Branches; $i++) { $lines += '    }' }
    $lines += '}'
    Set-Content -LiteralPath (Join-Path $Workspace 'src/sample.ps1') -Value ($lines -join "`n") -Encoding UTF8
}

function Write-EntryConfig {
    param([string]$Workspace, [string]$Mode = 'advisory')
    $config = @{
        schema = 'complexity-config/v1'
        mode = $Mode
        baseline = 'docs/complexity-baseline.json'
        include = @('**/*.ps1')
        exclude = @()
        thresholds = @{ function = @{ cyclomatic = @{ report = 1; warn = 2; fail = 3 } } }
        gate = @{ allowNoTools = $true }
        heuristic = @{ canFail = $true }
        adapters = @{ prefer = @{ powershell = @('heuristic-powershell') } }
        overrides = @()
    }
    $json = $config | ConvertTo-Json -Depth 10
    Set-Content -LiteralPath (Join-Path $Workspace 'docs/complexity-config.json') -Value $json -Encoding UTF8
}

$workspace = New-EntryWorkspace
try {
    Write-EntryFixture -Workspace $workspace -Branches 4
    Write-EntryConfig -Workspace $workspace

    # E1: advisory は exit 0、JSON スキーマ・heuristic coverage
    $r = Invoke-ComplexityCheck -Root $workspace -Format json -NoTimestamp
    Assert-Eq 'E1 advisory exit code' $r.ExitCode 0
    Assert-Contains 'E1 report schema' $r.Text 'complexity-report/v1'
    $parsed = $r.Text | ConvertFrom-Json
    Assert-Eq 'E1 report mode' $parsed.mode 'advisory'
    Assert-True 'E1 heuristic coverage' (@($parsed.coverage | Where-Object { $_.status -eq 'heuristic' }).Count -gt 0) 'no heuristic coverage'

    # E2: gate + baseline 不在 -> exit 2
    $r = Invoke-ComplexityCheck -Root $workspace -Gate
    Assert-Eq 'E2 gate without baseline is exit 2' $r.ExitCode 2

    # E3: baseline 更新 -> exit 0、ファイル生成
    $r = Invoke-ComplexityCheck -Root $workspace -UpdateBaseline
    Assert-Eq 'E3 update baseline exit code' $r.ExitCode 0
    Assert-True 'E3 baseline updated flag' $r.BaselineUpdated 'flag false'
    Assert-True 'E3 baseline file exists' (Test-Path -LiteralPath (Join-Path $workspace 'docs/complexity-baseline.json')) 'missing baseline'

    # E4: baseline あり gate -> exit 0
    $r = Invoke-ComplexityCheck -Root $workspace -Gate
    Assert-Eq 'E4 gate with baseline exit 0' $r.ExitCode 0

    # E5: 悪化 -> exit 1
    Write-EntryFixture -Workspace $workspace -Branches 8
    $r = Invoke-ComplexityCheck -Root $workspace -Gate
    Assert-Eq 'E5 worsened gate exit 1' $r.ExitCode 1

    # E6: -NoBaseline は絶対閾値で exit 1
    $r = Invoke-ComplexityCheck -Root $workspace -Gate -NoBaseline
    Assert-Eq 'E6 NoBaseline gate exit 1' $r.ExitCode 1

    # E7: 設定 mode:"gate" 単独（-Gate なし）で baseline 不在 -> exit 2
    Write-EntryConfig -Workspace $workspace -Mode 'gate'
    Remove-Item -LiteralPath (Join-Path $workspace 'docs/complexity-baseline.json') -Force
    $r = Invoke-ComplexityCheck -Root $workspace
    Assert-Eq 'E7 config mode gate is effective' $r.ExitCode 2
    Write-EntryConfig -Workspace $workspace

    # E7b: -OutFile は LF 終端で決定的に書かれる
    $outRel = 'docs/report-test.md'
    $r = Invoke-ComplexityCheck -Root $workspace -OutFile $outRel
    $outFull = Join-Path $workspace 'docs/report-test.md'
    Assert-True 'E7b outfile exists' (Test-Path -LiteralPath $outFull) 'missing'
    $outBytes = [System.IO.File]::ReadAllBytes($outFull)
    Assert-True 'E7b outfile ends with LF' ($outBytes.Length -gt 0 -and $outBytes[$outBytes.Length - 1] -eq 10) 'no LF'
    Assert-True 'E7b outfile has no CR' (-not (Test-HasCarriageReturn -Path $outFull)) 'CR found'

    # E12: Markdown の必須見出し
    $r = Invoke-ComplexityCheck -Root $workspace
    foreach ($heading in @('## Summary', '## Tools', '## Coverage', '## Findings', '## Baseline')) {
        Assert-Contains ('E12 heading ' + $heading) $r.Text $heading
    }

    # E13: -NoTimestamp の2回実行がバイト一致
    $r1 = Invoke-ComplexityCheck -Root $workspace -Format json -NoTimestamp
    $r2 = Invoke-ComplexityCheck -Root $workspace -Format json -NoTimestamp
    Assert-Eq 'E13 deterministic JSON' $r1.Text $r2.Text
} finally {
    Remove-Item -LiteralPath $workspace -Recurse -Force -ErrorAction SilentlyContinue
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
