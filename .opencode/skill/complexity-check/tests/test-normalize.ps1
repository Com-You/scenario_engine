<#
.SYNOPSIS
  test-normalize.ps1 - Normalize.psm1 の単体テスト (重複排除・レベル判定・coverage・ファイル合計)。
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

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Join-Path $here '../scripts/lib/Common.psm1') -Force
Import-Module (Join-Path $here '../scripts/lib/Normalize.psm1') -Force -DisableNameChecking

$tmpRoot = Join-Path $env:TEMP ('complexity-normalize-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmpRoot -Force | Out-Null
foreach ($relative in @('src/app.py', 'src/util.ts', 'ps/sample.ps1', 'main.go', 'web/app.ts', 'tests/test_app.py')) {
    $full = Join-Path $tmpRoot $relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $full) -Force | Out-Null
    [System.IO.File]::WriteAllText($full, 'x = 1')
}

function New-TestConfig {
    param(
        [hashtable]$Function = @{
            cyclomatic = @{ report = 8; warn = 10; fail = 20 }
            cognitive  = @{ report = 8; warn = 10; fail = 15 }
            parameters = @{ report = $null; warn = $null; fail = $null }
        },
        [hashtable]$File = @{
            cyclomaticTotal = @{ report = 80; warn = 100; fail = $null }
        },
        $Overrides = @()
    )
    return [pscustomobject]@{
        Thresholds     = @{ function = $Function; file = $File }
        Overrides      = @($Overrides)
        Heuristic      = @{ CanFail = $false }
        AdaptersPrefer = @{}
        BaselinePolicy = @{ failOn = 'new-or-worse' }
    }
}

function New-RawFinding {
    param(
        [string]$File,
        [int]$Line,
        [string]$Function,
        [string]$Metric,
        $Value,
        [string]$Tool = 'ruff',
        [string]$Language = 'python',
        [string]$Confidence = 'exact'
    )
    return [pscustomobject]@{
        File       = $File
        Line       = $Line
        Function   = $Function
        Metric     = $Metric
        Value      = $Value
        Tool       = $Tool
        Language   = $Language
        Confidence = $Confidence
    }
}

function Get-Finding($result, [int]$line, [string]$metric) {
    return @($result.Findings | Where-Object { [int]$_.Line -eq $line -and $_.Metric -ieq $metric })[0]
}

function Get-Coverage($result, [string]$language, [string]$metric) {
    return @($result.Coverage | Where-Object { $_.Language -ieq $language -and $_.Metric -ieq $metric })[0]
}

try {
    $config = New-TestConfig
    $appFile = Join-Path $tmpRoot 'src/app.py'

    # --- 等値は発火せず +1 で発火する ---
    $raw = @(
        New-RawFinding -File $appFile -Line 10 -Function 'a' -Metric 'cyclomatic' -Value 10
        New-RawFinding -File $appFile -Line 20 -Function 'b' -Metric 'cyclomatic' -Value 11
        New-RawFinding -File $appFile -Line 30 -Function 'c' -Metric 'cyclomatic' -Value 20
        New-RawFinding -File $appFile -Line 40 -Function 'd' -Metric 'cyclomatic' -Value 21
        New-RawFinding -File $appFile -Line 50 -Function 'e' -Metric 'cyclomatic' -Value 8
    )
    $result = Convert-ToFindings -RawFindings $raw -ToolResults @() -Files @($appFile) -Config $config -Root $tmpRoot
    Assert-Eq 'N1 equal warn threshold stays report' (Get-Finding $result 10 'cyclomatic').Level 'report'
    Assert-Eq 'N2 warn threshold +1 becomes warn' (Get-Finding $result 20 'cyclomatic').Level 'warn'
    Assert-Eq 'N3 equal fail threshold stays warn' (Get-Finding $result 30 'cyclomatic').Level 'warn'
    Assert-Eq 'N4 fail threshold +1 becomes fail' (Get-Finding $result 40 'cyclomatic').Level 'fail'
    Assert-True 'N5 equal report threshold is dropped' ($null -eq (Get-Finding $result 50 'cyclomatic')) 'finding should not exist'
    Assert-Eq 'N6 only triggered findings are emitted' @($result.Findings).Count 4

    # --- 絶対パス -> Root 相対 '/' 区切り ---
    Assert-Eq 'N7 absolute file is normalized to relative' (Get-Finding $result 10 'cyclomatic').File 'src/app.py'
    $rawRelative = @(New-RawFinding -File 'src/app.py' -Line 10 -Function 'a' -Metric 'cyclomatic' -Value 10)
    $resultRelative = Convert-ToFindings -RawFindings $rawRelative -ToolResults @() -Files @($appFile) -Config $config -Root $tmpRoot
    Assert-Eq 'N8 relative file stays relative' (Get-Finding $resultRelative 10 'cyclomatic').File 'src/app.py'

    # --- 重複排除 (最大値) ---
    $rawDup = @(
        New-RawFinding -File $appFile -Line 15 -Function 'dup' -Metric 'cyclomatic' -Value 5
        New-RawFinding -File $appFile -Line 15 -Function 'dup' -Metric 'cyclomatic' -Value 12
    )
    $resultDup = Convert-ToFindings -RawFindings $rawDup -ToolResults @() -Files @($appFile) -Config $config -Root $tmpRoot
    Assert-Eq 'N9 duplicate collapses to one' @($resultDup.Findings | Where-Object { $_.Metric -eq 'cyclomatic' }).Count 1
    Assert-Eq 'N10 duplicate keeps max value' (Get-Finding $resultDup 15 'cyclomatic').Value 12

    # --- overrides (後勝ち・null 無効化) ---
    $overrideConfig = New-TestConfig -Overrides @(
        @{ path = '**/tests/**'; thresholds = @{ function = @{ cyclomatic = @{ warn = 30; fail = $null } } } }
    )
    $testFile = Join-Path $tmpRoot 'tests/test_app.py'
    $rawOverride = @(New-RawFinding -File $testFile -Line 5 -Function 't' -Metric 'cyclomatic' -Value 31)
    $resultOverride = Convert-ToFindings -RawFindings $rawOverride -ToolResults @() -Files @($testFile) -Config $overrideConfig -Root $tmpRoot
    Assert-Eq 'N11 override disables fail and raises warn' (Get-Finding $resultOverride 5 'cyclomatic').Level 'warn'

    # --- ファイル指標 cyclomaticTotal は関数 cyclomatic の合計 ---
    $totalConfig = New-TestConfig -File @{ cyclomaticTotal = @{ report = 20; warn = 100; fail = $null } }
    $rawTotal = @(
        New-RawFinding -File $appFile -Line 10 -Function 'a' -Metric 'cyclomatic' -Value 10
        New-RawFinding -File $appFile -Line 20 -Function 'b' -Metric 'cyclomatic' -Value 15
    )
    $resultTotal = Convert-ToFindings -RawFindings $rawTotal -ToolResults @() -Files @($appFile) -Config $totalConfig -Root $tmpRoot
    $totalFinding = @($resultTotal.Findings | Where-Object { $_.Metric -eq 'cyclomaticTotal' })[0]
    Assert-True 'N12 file total is synthesized' ($null -ne $totalFinding) 'no cyclomaticTotal finding'
    Assert-Eq 'N13 file total sums function cyclomatic' $totalFinding.Value 25
    Assert-Eq 'N14 file total has empty function' $totalFinding.Function ''
    Assert-Eq 'N15 file total level from file scope' $totalFinding.Level 'report'

    # --- ツールがファイル値を出した場合はそれを採用 (合成しない) ---
    $rawProvided = @(
        New-RawFinding -File $appFile -Line 10 -Function 'a' -Metric 'cyclomatic' -Value 10
        New-RawFinding -File $appFile -Line 1 -Function '' -Metric 'cyclomaticTotal' -Value 99
    )
    $resultProvided = Convert-ToFindings -RawFindings $rawProvided -ToolResults @() -Files @($appFile) -Config $totalConfig -Root $tmpRoot
    $providedTotals = @($resultProvided.Findings | Where-Object { $_.Metric -eq 'cyclomaticTotal' })
    Assert-Eq 'N16 provided file total is not double-counted' $providedTotals.Count 1
    Assert-Eq 'N17 provided file total keeps value' $providedTotals[0].Value 99

    # --- coverage: available / heuristic / unavailable ---
    $tools = @(
        [pscustomobject]@{ Language = 'python'; Tool = 'ruff'; Status = 'used'; Metrics = @('cyclomatic'); ReasonCode = $null; Confidence = 'exact'; SemanticsVerified = $true }
        [pscustomobject]@{ Language = 'powershell'; Tool = 'heuristic-powershell'; Status = 'used'; Metrics = @('cyclomatic'); ReasonCode = $null; Confidence = 'heuristic'; SemanticsVerified = $false }
        [pscustomobject]@{ Language = 'go'; Tool = 'golangci-lint'; Status = 'error'; Metrics = @(); ReasonCode = 'timeout'; Confidence = 'exact'; SemanticsVerified = $false }
        [pscustomobject]@{ Language = 'typescript'; Tool = 'biome'; Status = 'report-only'; Metrics = @('cyclomatic'); ReasonCode = 'cannot-enforce-threshold'; Confidence = 'exact'; SemanticsVerified = $false }
    )
    $files = @($appFile, (Join-Path $tmpRoot 'ps/sample.ps1'), (Join-Path $tmpRoot 'main.go'), (Join-Path $tmpRoot 'web/app.ts'))
    $coverageResult = Convert-ToFindings -RawFindings @() -ToolResults $tools -Files $files -Config $config -Root $tmpRoot

    $pythonCyclomatic = Get-Coverage $coverageResult 'python' 'cyclomatic'
    Assert-Eq 'N18 exact used tool is available' $pythonCyclomatic.Status 'available'
    Assert-Eq 'N19 available lists used tool' ($pythonCyclomatic.Tools -join ',') 'ruff'
    Assert-Eq 'N20 available keeps semanticsVerified' $pythonCyclomatic.SemanticsVerified $true

    $powerShellCyclomatic = Get-Coverage $coverageResult 'powershell' 'cyclomatic'
    Assert-Eq 'N21 heuristic-only is heuristic' $powerShellCyclomatic.Status 'heuristic'
    Assert-Eq 'N22 heuristic lists heuristic tool' ($powerShellCyclomatic.Tools -join ',') 'heuristic-powershell'
    Assert-Eq 'N23 heuristic is not semanticsVerified' $powerShellCyclomatic.SemanticsVerified $false

    $goCyclomatic = Get-Coverage $coverageResult 'go' 'cyclomatic'
    Assert-Eq 'N24 error tool is not available' $goCyclomatic.Status 'unavailable'
    Assert-Eq 'N25 error tool reason is tool-error' $goCyclomatic.ReasonCode 'tool-error'
    Assert-Eq 'N26 error tool lists no tools' ($goCyclomatic.Tools -join ',') ''

    $tsCyclomatic = Get-Coverage $coverageResult 'typescript' 'cyclomatic'
    Assert-Eq 'N27 report-only is unavailable' $tsCyclomatic.Status 'unavailable'
    Assert-Eq 'N28 report-only reason is cannot-enforce-threshold' $tsCyclomatic.ReasonCode 'cannot-enforce-threshold'

    $pythonCognitive = Get-Coverage $coverageResult 'python' 'cognitive'
    Assert-Eq 'N29 metric without tool is no-tool' $pythonCognitive.ReasonCode 'no-tool'
    Assert-True 'N30 no-tool is not available' ($pythonCognitive.Status -eq 'unavailable') 'status was not unavailable'

    $parameterCoverage = @($coverageResult.Coverage | Where-Object { $_.Metric -ieq 'parameters' })
    Assert-Eq 'N31 all-null metric is excluded from coverage' $parameterCoverage.Count 0

    # --- report-only の heuristic も coverage は heuristic ---
    $tsFile = Join-Path $tmpRoot 'web/app.ts'
    New-Item -ItemType Directory -Path (Split-Path -Parent $tsFile) -Force | Out-Null
    Set-Content -LiteralPath $tsFile -Value 'const x = 1;' -Encoding UTF8
    $tsTools = @(
        [pscustomobject]@{ Language = 'typescript'; Tool = 'heuristic-ts'; Status = 'report-only'; Metrics = @('cyclomatic'); ReasonCode = 'cannot-enforce-threshold'; Confidence = 'heuristic'; SemanticsVerified = $false }
    )
    $tsCoverage = Convert-ToFindings -RawFindings @() -ToolResults $tsTools -Files @($tsFile) -Config $config -Root $tmpRoot
    Assert-Eq 'N34 report-only heuristic is heuristic' (Get-Coverage $tsCoverage 'typescript' 'cyclomatic').Status 'heuristic'

    # --- heuristic の fail は canFail=false なら warn に丸める ---
    $rawHeuristic = @(
        New-RawFinding -File $appFile -Line 30 -Function 'h' -Metric 'cyclomatic' -Value 99 -Tool 'heuristic-powershell' -Language 'powershell' -Confidence 'heuristic'
    )
    $capped = Convert-ToFindings -RawFindings $rawHeuristic -ToolResults @() -Files @($appFile) -Config $config -Root $tmpRoot
    Assert-Eq 'N35 heuristic fail is capped to warn' (@($capped.Findings | Where-Object { $_.Metric -eq 'cyclomatic' })[0].Level) 'warn'

    # --- canFail=true なら fail のまま ---
    $canFailConfig = New-TestConfig
    $canFailConfig.Heuristic.CanFail = $true
    $uncapped = Convert-ToFindings -RawFindings $rawHeuristic -ToolResults @() -Files @($appFile) -Config $canFailConfig -Root $tmpRoot
    Assert-Eq 'N36 heuristic fail allowed when canFail' (@($uncapped.Findings | Where-Object { $_.Metric -eq 'cyclomatic' })[0].Level) 'fail'

    # --- 決定的 (2 回同じ) ---
    $again = Convert-ToFindings -RawFindings $raw -ToolResults @() -Files @($appFile) -Config $config -Root $tmpRoot
    Assert-True 'N32 findings are deterministic' ((ConvertTo-JsonDeterministic -InputObject $result.Findings) -ceq (ConvertTo-JsonDeterministic -InputObject $again.Findings)) 'findings differ'
    Assert-True 'N33 coverage is deterministic' ((ConvertTo-JsonDeterministic -InputObject $coverageResult.Coverage) -ceq (ConvertTo-JsonDeterministic -InputObject (Convert-ToFindings -RawFindings @() -ToolResults $tools -Files $files -Config $config -Root $tmpRoot).Coverage)) 'coverage differ'
} finally {
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
