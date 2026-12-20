<#
.SYNOPSIS
  test-heuristic.ps1 - Heuristic.psm1 (PowerShell 近似測定) の単体テスト。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  PowerShell 5.1 対応。作業領域は $env:COMPLEXITY_CHECK_TEST_WORKSPACE
  (無ければ $env:TEMP 配下) に作り、終了時に削除する。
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

function Get-MetricValue($findings, $functionName, $metric) {
    $matches = @($findings | Where-Object { $_.Function -eq $functionName -and $_.Metric -eq $metric })
    if ($matches.Count -eq 0) { return $null }
    return $matches[0].Value
}

$here = $PSScriptRoot
$skillRoot = Split-Path -Parent $here
Import-Module (Join-Path $here '../scripts/lib/Heuristic.psm1') -Force

$sample = Join-Path $here 'fixtures/powershell/sample.ps1'
$cli = Join-Path $here '../scripts/measure-heuristic.ps1'

$workspace = $env:COMPLEXITY_CHECK_TEST_WORKSPACE
$ownsWorkspace = $false
if ([string]::IsNullOrWhiteSpace($workspace)) {
    $workspace = Join-Path ([System.IO.Path]::GetTempPath()) ('complexity-heuristic-' + [Guid]::NewGuid().ToString('N'))
    $ownsWorkspace = $true
}
$work = Join-Path $workspace 'heuristic'
New-Item -ItemType Directory -Path $work -Force | Out-Null

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

try {
    # --- 既知 fixture: sample.ps1 ---
    $sampleFull = [System.IO.Path]::GetFullPath($sample)
    $findings = @(Measure-PowerShellComplexity -Path $sampleFull)

    Assert-Eq 'S1 finding count (1 function x 5 + file total)' $findings.Count 6
    Assert-Eq 'S2 Get-Status cyclomatic' (Get-MetricValue $findings 'Get-Status' 'cyclomatic') 6
    Assert-Eq 'S3 Get-Status cognitive' (Get-MetricValue $findings 'Get-Status' 'cognitive') 7
    Assert-Eq 'S4 Get-Status nestingDepth' (Get-MetricValue $findings 'Get-Status' 'nestingDepth') 2
    Assert-Eq 'S5 Get-Status length' (Get-MetricValue $findings 'Get-Status' 'length') 20
    Assert-Eq 'S6 Get-Status parameters' (Get-MetricValue $findings 'Get-Status' 'parameters') 2
    Assert-Eq 'S7 file cyclomaticTotal' (Get-MetricValue $findings '<script>' 'cyclomaticTotal') 6

    $badMeta = @($findings | Where-Object {
            $_.Confidence -ne 'heuristic' -or $_.Tool -ne 'heuristic-powershell' -or $_.Language -ne 'powershell'
        })
    Assert-Eq 'S8 all findings carry heuristic metadata' $badMeta.Count 0
    Assert-Eq 'S9 no negative values' (@($findings | Where-Object { $_.Value -lt 0 }).Count) 0
    Assert-Eq 'S10 clean file has no note' (@($findings | Where-Object { $null -ne $_.Note }).Count) 0

    # --- 複数関数 fixture (3関数以上の cyclomatic 期待値 + スクリプト直下) ---
    $multiPath = Join-Path $work 'multi.ps1'
    $multiSource = @'
function Alpha {
    param([int]$a)
    return $a
}

function Beta {
    param(
        [int]$a,
        [int]$b
    )
    if ($a -gt 0) { return 'p' }
    elseif ($a -lt 0) { return 'n' }
    return 'z'
}

function Gamma {
    param([int[]]$items)
    $sum = 0
    foreach ($i in $items) {
        if ($i -gt 10 -or $i -lt 0) {
            $sum += 1
        }
        while ($sum -gt 100) { $sum = 0 }
    }
    return $sum
}

function Delta {
    param($x)
    switch ($x) {
        1 { 'one' }
        default { 'other' }
    }
    try {
        return $x
    } catch {
        return 'err'
    }
}

function Epsilon($a, $b) {
    return $a
}

if ($true) {
    Write-Output 'script-level'
}
'@
    [System.IO.File]::WriteAllText($multiPath, $multiSource, $utf8NoBom)

    $multi = @(Measure-PowerShellComplexity -Path $multiPath)
    Assert-Eq 'M1 Alpha cyclomatic (no branches)' (Get-MetricValue $multi 'Alpha' 'cyclomatic') 1
    Assert-Eq 'M2 Beta cyclomatic (if + elseif)' (Get-MetricValue $multi 'Beta' 'cyclomatic') 3
    Assert-Eq 'M3 Gamma cyclomatic (foreach/if/-or/while)' (Get-MetricValue $multi 'Gamma' 'cyclomatic') 5
    Assert-Eq 'M4 Delta cyclomatic (switch + catch)' (Get-MetricValue $multi 'Delta' 'cyclomatic') 3
    Assert-Eq 'M5 Epsilon cyclomatic (header args)' (Get-MetricValue $multi 'Epsilon' 'cyclomatic') 1
    Assert-Eq 'M6 Alpha parameters' (Get-MetricValue $multi 'Alpha' 'parameters') 1
    Assert-Eq 'M7 Beta parameters (param block)' (Get-MetricValue $multi 'Beta' 'parameters') 2
    Assert-Eq 'M8 Epsilon parameters (header only)' (Get-MetricValue $multi 'Epsilon' 'parameters') 2
    Assert-Eq 'M9 Gamma nestingDepth' (Get-MetricValue $multi 'Gamma' 'nestingDepth') 2
    Assert-Eq 'M10 Gamma cognitive' (Get-MetricValue $multi 'Gamma' 'cognitive') 7
    Assert-Eq 'M11 file total = functions + script-level' (Get-MetricValue $multi '<script>' 'cyclomaticTotal') 14

    $scriptOnly = @($multi | Where-Object { $_.Function -eq '<script>' })
    Assert-Eq 'M12 script-level contributes to file total only' $scriptOnly.Count 1
    Assert-Eq 'M13 script-level metric is cyclomaticTotal' $scriptOnly[0].Metric 'cyclomaticTotal'
    Assert-Eq 'M14 no negative values in multi' (@($multi | Where-Object { $_.Value -lt 0 }).Count) 0

    # --- PS7 の && / || を演算子として数える (PS5.1 でもトークン化される) ---
    $opsPath = Join-Path $work 'ops.ps1'
    $opsSource = @'
function Ops {
    param($a, $b)
    if ($a && $b) { return 1 }
    if ($a || $b) { return 2 }
    return 0
}
'@
    [System.IO.File]::WriteAllText($opsPath, $opsSource, $utf8NoBom)
    $ops = @(Measure-PowerShellComplexity -Path $opsPath)
    Assert-Eq 'O1 && and || counted (if + && + if + ||)' (Get-MetricValue $ops 'Ops' 'cyclomatic') 5
    Assert-Eq 'O2 operators stay non-negative' (@($ops | Where-Object { $_.Value -lt 0 }).Count) 0

    # --- nullable 型の '?' は分岐として数えない ---
    $nullablePath = Join-Path $work 'nullable.ps1'
    [System.IO.File]::WriteAllText($nullablePath, "function Nullable {`n    param([int]`$a)`n    return `$a`n}`n", $utf8NoBom)
    $nullable = @(Measure-PowerShellComplexity -Path $nullablePath)
    Assert-Eq 'O3 nullable question mark is not counted' (Get-MetricValue $nullable 'Nullable' 'cyclomatic') 1

    # --- 構文エラーでも落ちず、注記付きで続行する ---
    $brokenPath = Join-Path $work 'broken.ps1'
    $brokenSource = @'
function Broken {
    if ($x {
        Write-Output 1
    }
}
'@
    [System.IO.File]::WriteAllText($brokenPath, $brokenSource, $utf8NoBom)

    $broken = @()
    $threw = $false
    try {
        $broken = @(Measure-PowerShellComplexity -Path $brokenPath)
    } catch {
        $threw = $true
    }
    Assert-True 'E1 syntax error does not throw' (-not $threw) 'unexpected throw'
    Assert-True 'E2 syntax error still returns findings' ($broken.Count -ge 1) "count=$($broken.Count)"
    Assert-Eq 'E3 syntax error keeps heuristic confidence' (@($broken | Where-Object { $_.Confidence -ne 'heuristic' }).Count) 0
    Assert-True 'E4 syntax error attaches a note' (@($broken | Where-Object { $null -ne $_.Note -and "$($_.Note)".Length -gt 0 }).Count -ge 1) 'no note'
    Assert-True 'E5 syntax error file total exists' (@($broken | Where-Object { $_.Function -eq '<script>' -and $_.Metric -eq 'cyclomaticTotal' }).Count -eq 1) 'missing file total'
    Assert-Eq 'E6 syntax error values non-negative' (@($broken | Where-Object { $_.Value -lt 0 }).Count) 0

    # --- CLI: JSON ---
    $exeName = if ($PSVersionTable.PSEdition -eq 'Core') { 'pwsh' } else { 'powershell' }
    $exe = (Get-Command $exeName -ErrorAction SilentlyContinue).Source
    if (-not $exe) { $exe = [System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName }

    $jsonRaw = & $exe -NoProfile -ExecutionPolicy Bypass -File $cli -Path $sampleFull -Format json 2>$null
    $jsonExit = $LASTEXITCODE
    $jsonText = (@($jsonRaw) -join "`n")
    Assert-Eq 'C1 CLI json exit code' $jsonExit 0

    $parsed = $null
    $parseOk = $false
    try {
        $parsed = ConvertFrom-Json -InputObject $jsonText -ErrorAction Stop
        $parseOk = $true
    } catch {
        $parseOk = $false
    }
    Assert-True 'C2 CLI json is parseable' $parseOk $jsonText
    if ($parseOk) {
        Assert-Eq 'C3 CLI json schema' $parsed.schema 'complexity-heuristic/v1'
        Assert-Eq 'C4 CLI json finding count' (@($parsed.findings).Count) 6
        $cliCyclomatic = @($parsed.findings | Where-Object { $_.function -eq 'Get-Status' -and $_.metric -eq 'cyclomatic' })
        Assert-Eq 'C5 CLI json Get-Status cyclomatic' $cliCyclomatic[0].value 6
        Assert-Eq 'C6 CLI json confidence' $cliCyclomatic[0].confidence 'heuristic'
    }

    # --- CLI: Markdown ---
    $mdRaw = & $exe -NoProfile -ExecutionPolicy Bypass -File $cli -Path $sampleFull -Format md 2>$null
    $mdExit = $LASTEXITCODE
    $mdText = (@($mdRaw) -join "`n")
    Assert-Eq 'C7 CLI md exit code' $mdExit 0
    Assert-True 'C8 CLI md has table header' ($mdText -match '\| File \| Line \| Function \| Metric \| Value \| Confidence \|') $mdText
    Assert-True 'C9 CLI md lists Get-Status' ($mdText -match 'Get-Status') $mdText
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
    if ($ownsWorkspace) {
        Remove-Item -LiteralPath $workspace -Recurse -Force -ErrorAction SilentlyContinue
    }
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
