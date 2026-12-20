<#
.SYNOPSIS
  test-baseline.ps1 - Baseline.psm1 の単体テスト (初回生成・比較・部分更新・封じ込め・不在)。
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

function Assert-ThrowsCode($name, $code, [scriptblock]$sb) {
    $script:cases++
    try {
        & $sb | Out-Null
        $script:fail++
        "FAIL: $name (no throw)"
    } catch {
        $actual = $null
        if ($_.Exception.Data.Contains('Code')) { $actual = $_.Exception.Data['Code'] }
        if ("$actual" -ceq $code) { "PASS: $name" }
        else { $script:fail++; "FAIL: $name (code=[$actual] want=[$code] msg=$($_.Exception.Message))" }
    }
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Join-Path $here '../scripts/lib/Common.psm1') -Force
Import-Module (Join-Path $here '../scripts/lib/Baseline.psm1') -Force

$tmpRoot = Join-Path $env:TEMP ('complexity-baseline-' + [Guid]::NewGuid().ToString('N'))
$outsideRoot = Join-Path $env:TEMP ('complexity-baseline-outside-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmpRoot -Force | Out-Null
New-Item -ItemType Directory -Path $outsideRoot -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $tmpRoot 'docs') -Force | Out-Null

function New-TestFinding {
    param(
        [string]$File,
        [int]$Line,
        [string]$Function,
        [string]$Metric,
        $Value,
        [string]$Level = 'warn',
        [string]$Tool = 'ruff'
    )
    return [pscustomobject]@{
        File     = $File
        Line     = $Line
        Function = $Function
        Metric   = $Metric
        Value    = $Value
        Level    = $Level
        Tool     = $Tool
    }
}

function Get-BaselineFinding($baseline, [string]$key) {
    return @($baseline.Findings | Where-Object { $_.key -ceq $key })[0]
}

$configA = [pscustomobject]@{
    Thresholds = @{ function = @{ cyclomatic = @{ report = 8; warn = 10; fail = 20 } } }
}
$configB = [pscustomobject]@{
    Thresholds = @{ function = @{ cyclomatic = @{ report = 8; warn = 10; fail = 30 } } }
}

try {
    $baselinePath = 'docs/complexity-baseline.json'

    # --- baseline 不在は $null ---
    Assert-True 'B1 missing baseline returns null' ($null -eq (Read-Baseline -Root $tmpRoot -Path $baselinePath)) 'not null'

    # --- 初回生成 ---
    $initial = @(
        New-TestFinding -File 'src/app.py' -Line 10 -Function 'handle' -Metric 'cyclomatic' -Value 20 -Level 'warn'
        New-TestFinding -File 'src/app.py' -Line 1 -Function '' -Metric 'cyclomaticTotal' -Value 120 -Level 'warn'
        New-TestFinding -File 'src/old.py' -Line 3 -Function 'legacy' -Metric 'cyclomatic' -Value 5 -Level 'report'
    )
    $written = Write-Baseline -Root $tmpRoot -Path $baselinePath -Findings $initial -Config $configA -GeneratedAt '2026-12-05T00:00:00Z'
    Assert-Eq 'B2 schema is v1' $written.Schema 'complexity-baseline/v1'
    Assert-Eq 'B3 generatedAt is kept' $written.GeneratedAt '2026-12-05T00:00:00Z'
    Assert-Eq 'B4 configHash is computed' $written.ConfigHash (Get-ComplexityConfigHash -Config $configA)
    Assert-Eq 'B5 configHash is sha256 hex' $written.ConfigHash.Length 64
    Assert-Eq 'B6 all findings are written' @($written.Findings).Count 3
    Assert-Eq 'B7 keys use relative path + function + metric + ordinal' (($written.Findings | ForEach-Object { $_.key }) -join ',') 'src/app.py|@L1|cyclomaticTotal|1,src/app.py|handle|cyclomatic|1,src/old.py|legacy|cyclomatic|1'

    $bytes = [System.IO.File]::ReadAllBytes((Join-Path $tmpRoot $baselinePath))
    Assert-True 'B8 baseline JSON has no BOM' (-not ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)) 'BOM found'

    # --- 比較 4 分類 ---
    $current = @(
        New-TestFinding -File 'src/app.py' -Line 10 -Function 'handle' -Metric 'cyclomatic' -Value 25 -Level 'fail'
        New-TestFinding -File 'src/app.py' -Line 1 -Function '' -Metric 'cyclomaticTotal' -Value 120 -Level 'warn'
        New-TestFinding -File 'src/app.py' -Line 50 -Function 'newfunc' -Metric 'cyclomatic' -Value 30 -Level 'fail'
    )
    $comparison = Compare-Baseline -Findings $current -Baseline $written -Root $tmpRoot
    Assert-Eq 'B9 compared is true' $comparison.Compared $true
    Assert-Eq 'B10 new count' $comparison.New 1
    Assert-Eq 'B11 worse count' $comparison.Worse 1
    Assert-Eq 'B12 resolved count' $comparison.Resolved 1
    Assert-Eq 'B13 unchanged count' $comparison.Unchanged 1
    Assert-Eq 'B14 new key' ($comparison.NewKeys -join ',') 'src/app.py|newfunc|cyclomatic|1'
    Assert-Eq 'B15 worse key' ($comparison.WorseKeys -join ',') 'src/app.py|handle|cyclomatic|1'
    Assert-Eq 'B16 resolved key' ($comparison.ResolvedKeys -join ',') 'src/old.py|legacy|cyclomatic|1'

    $comparisonAgain = Compare-Baseline -Findings $current -Baseline $written -Root $tmpRoot
    Assert-Eq 'B17 same baseline yields same summary' ("{0}/{1}/{2}/{3}" -f $comparisonAgain.New, $comparisonAgain.Worse, $comparisonAgain.Resolved, $comparisonAgain.Unchanged) '1/1/1/1'

    # --- baseline 不在の比較は Compared=false ---
    $noBaseline = Compare-Baseline -Findings $current -Baseline $null -Root $tmpRoot
    Assert-Eq 'B18 null baseline is not compared' $noBaseline.Compared $false
    Assert-Eq 'B19 null baseline has zero counts' ("{0}/{1}/{2}/{3}" -f $noBaseline.New, $noBaseline.Worse, $noBaseline.Resolved, $noBaseline.Unchanged) '0/0/0/0'

    # --- 部分更新 (relative scope): 他ファイルのキーが消えない ---
    $mergePath = 'docs/merge-baseline.json'
    $mergeInitial = @(
        New-TestFinding -File 'a.py' -Line 10 -Function 'alpha' -Metric 'cyclomatic' -Value 10
        New-TestFinding -File 'b.py' -Line 20 -Function 'beta' -Metric 'cyclomatic' -Value 20
    )
    Write-Baseline -Root $tmpRoot -Path $mergePath -Findings $mergeInitial -Config $configA | Out-Null
    $mergeUpdate = @(
        New-TestFinding -File 'a.py' -Line 10 -Function 'alpha' -Metric 'cyclomatic' -Value 30
        New-TestFinding -File 'a.py' -Line 30 -Function 'gamma' -Metric 'cyclomatic' -Value 40
    )
    $merged = Write-Baseline -Root $tmpRoot -Path $mergePath -Findings $mergeUpdate -Config $configA -Merge -ScopeFiles @('a.py')
    Assert-Eq 'B20 merge keeps other files' @($merged.Findings).Count 3
    Assert-Eq 'B21 merge updates scoped key' (Get-BaselineFinding $merged 'a.py|alpha|cyclomatic|1').value 30
    Assert-Eq 'B22 merge adds scoped new key' (Get-BaselineFinding $merged 'a.py|gamma|cyclomatic|1').value 40
    Assert-Eq 'B23 merge retains unscoped key' (Get-BaselineFinding $merged 'b.py|beta|cyclomatic|1').value 20

    # --- 部分更新 (absolute scope) ---
    $mergeUpdateAbsolute = @(
        New-TestFinding -File 'b.py' -Line 20 -Function 'beta' -Metric 'cyclomatic' -Value 25
    )
    $mergedAbsolute = Write-Baseline -Root $tmpRoot -Path $mergePath -Findings $mergeUpdateAbsolute -Config $configA -Merge -ScopeFiles @((Join-Path $tmpRoot 'b.py'))
    Assert-Eq 'B24 absolute scope updates target file' (Get-BaselineFinding $mergedAbsolute 'b.py|beta|cyclomatic|1').value 25
    Assert-Eq 'B25 absolute scope keeps other files' (Get-BaselineFinding $mergedAbsolute 'a.py|alpha|cyclomatic|1').value 30

    # --- 同一関数名の出現順 ---
    $dupPath = 'docs/dup-baseline.json'
    $dupFindings = @(
        New-TestFinding -File 'dup.py' -Line 10 -Function 'dup' -Metric 'cyclomatic' -Value 10
        New-TestFinding -File 'dup.py' -Line 20 -Function 'dup' -Metric 'cyclomatic' -Value 20
    )
    $dupBaseline = Write-Baseline -Root $tmpRoot -Path $dupPath -Findings $dupFindings -Config $configA
    Assert-Eq 'B26 duplicate function names get ordinals' (($dupBaseline.Findings | ForEach-Object { $_.key }) -join ',') 'dup.py|dup|cyclomatic|1,dup.py|dup|cyclomatic|2'

    # --- configHash は閾値の変更で変わる ---
    $hashA = Get-ComplexityConfigHash -Config $configA
    $hashB = Get-ComplexityConfigHash -Config $configB
    Assert-True 'B27 configHash changes with thresholds' ($hashA -cne $hashB) 'hash did not change'
    $writtenB = Write-Baseline -Root $tmpRoot -Path 'docs/hash-b.json' -Findings $initial -Config $configB
    Assert-True 'B28 written configHash follows config' ($writtenB.ConfigHash -cne $written.ConfigHash) 'hash did not change'

    # --- ルート外の読み書きを拒否 ---
    $outsidePath = Join-Path $outsideRoot 'baseline.json'
    Assert-ThrowsCode 'B29 write outside root is rejected' 'COMPLEXITY_PATH_OUTSIDE_ROOT' {
        Write-Baseline -Root $tmpRoot -Path $outsidePath -Findings @() -Config $configA
    }
    Assert-ThrowsCode 'B30 read outside root is rejected' 'COMPLEXITY_PATH_OUTSIDE_ROOT' {
        Read-Baseline -Root $tmpRoot -Path $outsidePath
    }

    # --- 不正 baseline ---
    $invalidSchemaPath = Join-Path $tmpRoot 'docs/invalid-schema.json'
    [System.IO.File]::WriteAllText($invalidSchemaPath, '{ "schema": "complexity-baseline/v2", "findings": [] }')
    Assert-ThrowsCode 'B31 unknown baseline schema' 'COMPLEXITY_BASELINE_INVALID' {
        Read-Baseline -Root $tmpRoot -Path 'docs/invalid-schema.json'
    }
    $invalidJsonPath = Join-Path $tmpRoot 'docs/invalid.json'
    [System.IO.File]::WriteAllText($invalidJsonPath, '{ broken')
    Assert-ThrowsCode 'B32 invalid baseline JSON' 'COMPLEXITY_BASELINE_INVALID' {
        Read-Baseline -Root $tmpRoot -Path 'docs/invalid.json'
    }
} finally {
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $outsideRoot -Recurse -Force -ErrorAction SilentlyContinue
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
