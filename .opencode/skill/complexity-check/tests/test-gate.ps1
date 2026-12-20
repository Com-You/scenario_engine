<#
.SYNOPSIS
  test-gate.ps1 - Gate.psm1 の単体テスト (exit code 判定・優先順位・mode・canFail)。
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
Import-Module (Join-Path $here '../scripts/lib/Gate.psm1') -Force -DisableNameChecking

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

function New-TestComparison {
    param($Compared, $New, $Worse, $Resolved, $Unchanged)
    return [pscustomobject]@{
        Compared = $Compared
        New = $New
        Worse = $Worse
        Resolved = $Resolved
        Unchanged = $Unchanged
        NewKeys = @()
        WorseKeys = @()
        ResolvedKeys = @()
        UnchangedKeys = @()
    }
}

$config = [pscustomobject]@{
    Thresholds = @{ function = @{ cyclomatic = @{ report = 8; warn = 10; fail = 20 } } }
    BaselinePolicy = @{ failOn = 'new-or-worse' }
    Gate = @{ AllowNoTools = $false }
    Heuristic = @{ CanFail = $false }
}

$failFinding = New-TestFinding -File 'src/app.py' -Line 10 -Function 'handle' -Metric 'cyclomatic' -Value 23 -Level 'fail'
$heuristicFail = New-TestFinding -File 'src/app.ps1' -Line 5 -Function 'run' -Metric 'cyclomatic' -Value 9 -Level 'fail' -Tool 'heuristic-powershell' -Confidence 'heuristic'
$warnFinding = New-TestFinding -File 'src/app.py' -Line 12 -Function 'helper' -Metric 'cyclomatic' -Value 9 -Level 'warn'
$exactTool = New-TestTool -Status 'used'

try {
    # --- advisory: 設定・使い方エラー以外の合否は常に 0 ---
    $decision = Get-GateDecision -Findings @($failFinding) -BaselineComparison (New-TestComparison -Compared $false -New 0 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults (New-TestTool -Status 'error') -Config $config -Mode 'advisory'
    Assert-Eq 'G1 advisory is always exit 0' $decision.ExitCode 0

    # --- gate + baseline 不在 + -NoBaseline 未指定 -> exit 2 ---
    $decision = Get-GateDecision -Findings @($failFinding) -BaselineComparison (New-TestComparison -Compared $false -New 0 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults $exactTool -Config $config -Mode 'gate'
    Assert-Eq 'G2 gate missing baseline is exit 2' $decision.ExitCode 2
    Assert-True 'G2 reason is baseline-missing' (@($decision.Reasons) -contains 'baseline-missing') 'reason missing'

    # --- gate + -NoBaseline + fail (exact) -> exit 1 ---
    $decision = Get-GateDecision -Findings $failFinding -BaselineComparison $null -ToolResults $exactTool -Config $config -Mode 'gate' -NoBaseline
    Assert-Eq 'G3 gate NoBaseline fail exact is exit 1' $decision.ExitCode 1

    # --- gate + -NoBaseline + heuristic fail (canFail=false, AllowNoTools) -> exit 0 ---
    $decision = Get-GateDecision -Findings $heuristicFail -BaselineComparison $null -ToolResults (New-TestTool -Tool 'heuristic-powershell' -Status 'used' -Confidence 'heuristic') -Config $config -Mode 'gate' -NoBaseline -AllowNoTools
    Assert-Eq 'G4 gate NoBaseline heuristic fail is not blocked' $decision.ExitCode 0

    # --- gate + baseline compared (new=1) + fail (exact) -> exit 1 ---
    $decision = Get-GateDecision -Findings $failFinding -BaselineComparison (New-TestComparison -Compared $true -New 1 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults $exactTool -Config $config -Mode 'gate'
    Assert-Eq 'G5 gate fail new is exit 1' $decision.ExitCode 1

    # --- gate + baseline compared (unchanged fail) -> exit 0 ---
    $decision = Get-GateDecision -Findings $failFinding -BaselineComparison (New-TestComparison -Compared $true -New 0 -Worse 0 -Resolved 0 -Unchanged 1) -ToolResults $exactTool -Config $config -Mode 'gate'
    Assert-Eq 'G6 gate fail unchanged is exit 0' $decision.ExitCode 0

    # --- gate + error tool + baseline 不在 -> exit 2 (exit 2 優先) ---
    $decision = Get-GateDecision -Findings @() -BaselineComparison (New-TestComparison -Compared $false -New 0 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults (New-TestTool -Status 'error') -Config $config -Mode 'gate'
    Assert-Eq 'G7 exit 2 wins over tool error' $decision.ExitCode 2

    # --- gate + error tool + fail new -> exit 1 (tool-error) ---
    $decision = Get-GateDecision -Findings $failFinding -BaselineComparison (New-TestComparison -Compared $true -New 1 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults (New-TestTool -Status 'error') -Config $config -Mode 'gate'
    Assert-Eq 'G8 gate tool error is exit 1' $decision.ExitCode 1
    Assert-True 'G8 reason is tool-error' (@($decision.Reasons) -contains 'tool-error') 'reason missing'

    # --- gate + exact used 0 件 (heuristic のみ) -> exit 1 (used-zero) ---
    $decision = Get-GateDecision -Findings $warnFinding -BaselineComparison (New-TestComparison -Compared $true -New 0 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults (New-TestTool -Tool 'heuristic-powershell' -Status 'used' -Confidence 'heuristic') -Config $config -Mode 'gate'
    Assert-Eq 'G9 gate heuristic-only used is exit 1' $decision.ExitCode 1
    Assert-True 'G9 reason is used-zero' (@($decision.Reasons) -contains 'used-zero') 'reason missing'

    # --- gate + ツール不在 (used 0) + -AllowNoTools + NoBaseline + heuristic fail -> 0 ---
    $decision = Get-GateDecision -Findings $heuristicFail -BaselineComparison $null -ToolResults (New-TestTool -Tool 'heuristic-powershell' -Status 'skipped') -Config $config -Mode 'gate' -NoBaseline -AllowNoTools
    Assert-Eq 'G10 AllowNoTools skips used-zero but heuristic fail stays' $decision.ExitCode 0

    # --- gate + -AllowNoTools で exact used 0 でも fail (exact) はブロック対象 ---
    $decision = Get-GateDecision -Findings $failFinding -BaselineComparison $null -ToolResults @() -Config $config -Mode 'gate' -NoBaseline -AllowNoTools
    Assert-Eq 'G11 AllowNoTools does not bypass fail block' $decision.ExitCode 1

    # --- gate + heuristic canFail=true + heuristic fail -> exit 1 ---
    $cfgCanFail = [pscustomobject]@{
        Thresholds = $config.Thresholds
        BaselinePolicy = $config.BaselinePolicy
        Gate = $config.Gate
        Heuristic = @{ CanFail = $true }
    }
    $decision = Get-GateDecision -Findings $heuristicFail -BaselineComparison $null -ToolResults (New-TestTool -Tool 'heuristic-powershell' -Status 'used' -Confidence 'heuristic') -Config $cfgCanFail -Mode 'gate' -NoBaseline -AllowNoTools
    Assert-Eq 'G12 heuristic canFail fail is exit 1' $decision.ExitCode 1

    # --- gate + warn only (exact used, unchanged) -> exit 0 ---
    $decision = Get-GateDecision -Findings $warnFinding -BaselineComparison (New-TestComparison -Compared $true -New 0 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults $exactTool -Config $config -Mode 'gate'
    Assert-Eq 'G13 gate warn only is exit 0' $decision.ExitCode 0

    # --- gate + fail worse (worse=1) -> exit 1 ---
    $decision = Get-GateDecision -Findings $failFinding -BaselineComparison (New-TestComparison -Compared $true -New 0 -Worse 1 -Resolved 0 -Unchanged 1) -ToolResults $exactTool -Config $config -Mode 'gate'
    Assert-Eq 'G14 gate fail worse is exit 1' $decision.ExitCode 1

    # --- gate + confidence 未設定の fail は exact 扱いでブロック ---
    $noConfidenceFail = New-TestFinding -File 'src/app.py' -Line 10 -Function 'handle' -Metric 'cyclomatic' -Value 23 -Level 'fail' -Tool 'ruff' -Confidence ''
    $decision = Get-GateDecision -Findings $noConfidenceFail -BaselineComparison (New-TestComparison -Compared $true -New 1 -Worse 0 -Resolved 0 -Unchanged 0) -ToolResults $exactTool -Config $config -Mode 'gate'
    Assert-Eq 'G15 empty confidence fail is blocked' $decision.ExitCode 1
} finally {
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
