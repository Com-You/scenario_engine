<#
.SYNOPSIS
  test-report.ps1 - Report.psm1 の単体テスト (Markdown 見出し・JSON 決定的・scope.skipped・semanticsVerified・report-only)。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  PowerShell 5.1 対応。作業領域は $env:TEMP に作り、終了時に削除する。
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
    else { $script:fail++; "FAIL: $name" }
}

function Assert-ByteEqual($name, $a, $b) {
    $script:cases++
    $bytesA = [System.Text.Encoding]::UTF8.GetBytes([string]$a)
    $bytesB = [System.Text.Encoding]::UTF8.GetBytes([string]$b)
    $ok = ($bytesA.Length -eq $bytesB.Length)
    if ($ok) {
        for ($i = 0; $i -lt $bytesA.Length; $i++) {
            if ($bytesA[$i] -ne $bytesB[$i]) { $ok = $false; break }
        }
    }
    if ($ok) { "PASS: $name" }
    else { $script:fail++; "FAIL: $name (bytes differ)" }
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Join-Path $here '../scripts/lib/Common.psm1') -Force
Import-Module (Join-Path $here '../scripts/lib/Report.psm1') -Force -DisableNameChecking

function New-TestFinding {
    param(
        [string]$File,
        [int]$Line,
        [string]$Function,
        [string]$Metric,
        $Value,
        [string]$Level = 'warn',
        [string]$Tool = 'ruff',
        [string]$Confidence = 'exact'
    )
    return [pscustomobject]@{
        File       = $File
        Line       = $Line
        Function   = $Function
        Metric     = $Metric
        Value      = $Value
        Level      = $Level
        Tool       = $Tool
        Confidence = $Confidence
    }
}

function New-TestTool {
    param(
        [string]$Language = 'python',
        [string]$Tool = 'ruff',
        [string]$Status = 'used',
        [string]$Version = '0.16.4',
        $Metrics,
        [string]$ReasonCode = '',
        [string]$Confidence = 'exact',
        $SemanticsVerified = $true
    )
    return [pscustomobject]@{
        Language = $Language
        Tool = $Tool
        Status = $Status
        Version = $Version
        Metrics = @($Metrics)
        ReasonCode = $ReasonCode
        Confidence = $Confidence
        SemanticsVerified = $SemanticsVerified
    }
}

function New-TestCoverage {
    param([string]$Language, [string]$Metric, [string]$Status, $Tools, [string]$ReasonCode, $SemanticsVerified)
    return [pscustomobject]@{
        Language = $Language
        Metric = $Metric
        Status = $Status
        Tools = @($Tools)
        ReasonCode = $ReasonCode
        SemanticsVerified = $SemanticsVerified
    }
}

function New-TestResult {
    param($Findings, $Tools, $Coverage, $Scope, $Baseline, $Gate, $Mode, $Schema, $GeneratedAt)
    return [pscustomobject]@{
        Schema = $Schema
        GeneratedAt = $GeneratedAt
        Mode = $Mode
        Scope = $Scope
        Tools = $Tools
        Coverage = $Coverage
        Findings = $Findings
        Summary = @{ report = 0; warn = 0; fail = 1 }
        Baseline = $Baseline
        Gate = $Gate
    }
}

$failFinding = New-TestFinding -File 'src/app.py' -Line 10 -Function 'handle' -Metric 'cyclomatic' -Value 23 -Level 'fail'
$toolsResult = @(
    (New-TestTool -Language 'python' -Tool 'ruff' -Status 'used' -Version '0.16.4' -Metrics @('cyclomatic') -ReasonCode '' -SemanticsVerified $true)
)
$coverageResult = @(
    (New-TestCoverage -Language 'python' -Metric 'cyclomatic' -Status 'available' -Tools @((New-TestTool -Language 'python' -Tool 'ruff' -Status 'used')) -ReasonCode '' -SemanticsVerified $true)
    (New-TestCoverage -Language 'python' -Metric 'cognitive' -Status 'unavailable' -Tools @() -ReasonCode 'no-tool' -SemanticsVerified $false)
    (New-TestCoverage -Language 'powershell' -Metric 'cyclomatic' -Status 'heuristic' -Tools @((New-TestTool -Language 'powershell' -Tool 'heuristic-powershell' -Status 'used' -Confidence 'heuristic')) -ReasonCode '' -SemanticsVerified $false)
)
$scopeResult = [pscustomobject]@{
    Type = 'all'
    Base = $null
    Root = '.'
    Files = 42
    Skipped = [pscustomobject]@{ tooLarge = 0; binary = 1; reparsePoint = 0 }
}
$baselineResult = [pscustomobject]@{
    Compared = $true
    New = 1
    Worse = 0
    Resolved = 0
    Unchanged = 30
}
$gateResult = [pscustomobject]@{ ExitCode = 0; Reasons = @() }

$result = New-TestResult -Findings @($failFinding) -Tools $toolsResult -Coverage $coverageResult -Scope $scopeResult -Baseline $baselineResult -Gate $gateResult -Mode 'advisory' -Schema 'complexity-report/v1' -GeneratedAt '2026-12-05T00:00:00Z'

try {
    # --- R1: Markdown 必須見出し 5 種 ---
    $md = Format-ComplexityReport -Result $result -Format 'md'
    $mdLines = @($md -split "`n")
    Assert-True 'R1 heading Summary' ($mdLines -contains '## Summary') 'missing'
    Assert-True 'R1 heading Tools' ($mdLines -contains '## Tools') 'missing'
    Assert-True 'R1 heading Coverage' ($mdLines -contains '## Coverage') 'missing'
    Assert-True 'R1 heading Findings' ($mdLines -contains '## Findings') 'missing'
    Assert-True 'R1 heading Baseline' ($mdLines -contains '## Baseline') 'missing'

    # --- R2: -NoTimestamp の JSON が 2 回実行でバイト一致 ---
    $json1 = Format-ComplexityReport -Result $result -Format 'json' -NoTimestamp
    $json2 = Format-ComplexityReport -Result $result -Format 'json' -NoTimestamp
    Assert-ByteEqual 'R2 json -NoTimestamp is byte identical' $json1 $json2

    # --- R3: JSON は complexity-report/v1、generatedAt は -NoTimestamp で省略 ---
    Assert-Contains 'R3 json schema is complexity-report/v1' $json1 'complexity-report/v1'
    Assert-True 'R3 json -NoTimestamp omits generatedAt' ($json1 -notlike '*generatedAt*') 'generatedAt present'
    $jsonFull = Format-ComplexityReport -Result $result -Format 'json'
    Assert-Contains 'R3 json full has generatedAt' $jsonFull 'generatedAt'

    # --- R4: scope.skipped がレポートに出る ---
    $mdWithSkipped = Format-ComplexityReport -Result $result -Format 'md'
    Assert-Contains 'R4 md renders skipped binary' $mdWithSkipped 'skipped'
    Assert-Contains 'R4 md renders skipped reparsePoint' $mdWithSkipped 'reparsePoint'
    $jsonSkipped = Format-ComplexityReport -Result $result -Format 'json' -NoTimestamp
    Assert-Contains 'R4 json renders skipped tooLarge' $jsonSkipped 'tooLarge'

    # --- R5: semanticsVerified (available (unverified) 表示) ---
    $unverifiedResult = New-TestResult -Findings @($failFinding) -Tools $toolsResult -Coverage @(
        (New-TestCoverage -Language 'python' -Metric 'cyclomatic' -Status 'available' -Tools @((New-TestTool -Language 'python' -Tool 'ruff' -Status 'used')) -ReasonCode '' -SemanticsVerified $false)
    ) -Scope $scopeResult -Baseline $baselineResult -Gate $gateResult -Mode 'advisory' -Schema 'complexity-report/v1' -GeneratedAt '2026-12-05T00:00:00Z'
    $mdUnverified = Format-ComplexityReport -Result $unverifiedResult -Format 'md'
    Assert-Contains 'R5 md shows available (unverified)' $mdUnverified 'available (unverified)'
    Assert-Contains 'R5 md shows coverage warning for unverified' $mdUnverified 'coverage warning'
    Assert-Contains 'R5 md shows semanticsVerified false' $mdUnverified 'semanticsVerified=false'

    # --- R6: report-only の findings がレポートに描画される ---
    $reportOnlyFinding = New-TestFinding -File 'src/app.ts' -Line 3 -Function 'parse' -Metric 'cyclomatic' -Value 30 -Level 'report' -Tool 'biome'
    $reportOnlyResult = New-TestResult -Findings @($reportOnlyFinding) -Tools @() -Coverage @() -Scope $scopeResult -Baseline $baselineResult -Gate $gateResult -Mode 'advisory' -Schema 'complexity-report/v1' -GeneratedAt '2026-12-05T00:00:00Z'
    $mdReportOnly = Format-ComplexityReport -Result $reportOnlyResult -Format 'md'
    Assert-Contains 'R6 md renders report-only finding' $mdReportOnly 'level=report'

    # --- R6b: Ordinal ソート（JSON の findings 順序が決定的） ---
    $ordinalResult = New-TestResult -Findings @(
        (New-TestFinding -File 'b.py' -Line 1 -Function 'f' -Metric 'cyclomatic' -Value 9 -Level 'report' -Tool 'ruff'),
        (New-TestFinding -File 'A.py' -Line 1 -Function 'f' -Metric 'cyclomatic' -Value 9 -Level 'report' -Tool 'ruff')
    ) -Tools @() -Coverage @() -Scope $scopeResult -Baseline $baselineResult -Gate $gateResult -Mode 'advisory' -Schema 'complexity-report/v1' -GeneratedAt '2026-12-05T00:00:00Z'
    $jsonOrdinal = Format-ComplexityReport -Result $ordinalResult -Format 'json' -NoTimestamp
    $parsedOrdinal = $jsonOrdinal | ConvertFrom-Json
    Assert-Eq 'R6b ordinal sort puts A.py first' $parsedOrdinal.findings[0].file 'A.py'

    # --- R7: 上位 50 件、全件数、JSON 案内 ---
    $manyFindings = @()
    for ($i = 1; $i -le 60; $i++) {
        $manyFindings += @(New-TestFinding -File ('src/file' + $i + '.py') -Line 10 -Function ('fn' + $i) -Metric 'cyclomatic' -Value (60 - $i) -Level 'report')
    }
    $manyResult = New-TestResult -Findings $manyFindings -Tools @() -Coverage @() -Scope $scopeResult -Baseline $baselineResult -Gate $gateResult -Mode 'advisory' -Schema 'complexity-report/v1' -GeneratedAt '2026-12-05T00:00:00Z'
    $mdMany = Format-ComplexityReport -Result $manyResult -Format 'md'
    Assert-Contains 'R7 md shows total findings count' $mdMany 'total findings: 60'
    Assert-Contains 'R7 md shows top 50 limit' $mdMany 'showing top 50 findings'
} finally {
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
