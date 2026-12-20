<#
.SYNOPSIS
    complexity-check テストランナー (Pester 非依存・自前集計)。

.DESCRIPTION
    tests ディレクトリ直下の test-*.ps1 を列挙して子プロセスで実行し、
    PASS/FAIL を集計する。1件でも失敗 (exit != 0) があれば exit 1。

    作業領域は $env:TEMP\complexity-check-tests\<guid> に作成し、
    子テストには $env:COMPLEXITY_CHECK_TEST_WORKSPACE /
    $env:COMPLEXITY_CHECK_SKILL_ROOT として渡す。finally で必ず削除する。

.PARAMETER Filter
    実行するテストファイル名の glob (既定: test-*.ps1)。
    例: -Filter 'test-harness*'

.EXAMPLE
    powershell -File library/skills/complexity-check/tests/run-tests.ps1
    powershell -File library/skills/complexity-check/tests/run-tests.ps1 -Filter 'test-harness*'

.NOTES
    PowerShell 5.1 compatible. This file must keep its UTF-8 BOM.
#>
param(
    [string]$Filter = 'test-*.ps1'
)

$ErrorActionPreference = 'Stop'

$exeName = if ($PSVersionTable.PSEdition -eq 'Core') { 'pwsh' } else { 'powershell' }
$exe = (Get-Command $exeName -ErrorAction SilentlyContinue).Source
if (-not $exe) { $exe = [System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName }

$oldWorkspaceEnv = $env:COMPLEXITY_CHECK_TEST_WORKSPACE
$oldSkillRootEnv = $env:COMPLEXITY_CHECK_SKILL_ROOT
$workspaceRoot = Join-Path $env:TEMP 'complexity-check-tests'
$workspace = Join-Path $workspaceRoot ([Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $workspace -Force | Out-Null

$env:COMPLEXITY_CHECK_TEST_WORKSPACE = $workspace
$env:COMPLEXITY_CHECK_SKILL_ROOT = Split-Path -Parent $PSScriptRoot

$passed = 0
$failed = 0
$exitCode = 0

# test-helpers.ps1 matches the glob too, but it is a library, not a test case.
# test-common.ps1 is a real test script (Common.psm1) and must stay enumerated.
$helperNames = @('test-helpers.ps1')

try {
    $tests = @(
        Get-ChildItem -LiteralPath $PSScriptRoot -File -Filter 'test-*.ps1' -ErrorAction SilentlyContinue |
            Where-Object { $helperNames -notcontains $_.Name } |
            Where-Object { -not $Filter -or $_.Name -like $Filter } |
            Sort-Object -Property Name
    )

    foreach ($t in $tests) {
        $name = $t.Name
        $output = ''
        $code = 1
        $oldEap = $ErrorActionPreference
        try {
            # Native stderr is data here (test scripts may write diagnostics).
            $ErrorActionPreference = 'Continue'
            $raw = & $exe -NoProfile -ExecutionPolicy Bypass -File $t.FullName 2>&1
            if ($null -ne $LASTEXITCODE) { $code = [int]$LASTEXITCODE } else { $code = 1 }
            $output = ($raw | Out-String).Trim()
        } catch {
            $code = 1
            $output = $_.Exception.Message
        } finally {
            $ErrorActionPreference = $oldEap
        }

        if ($code -eq 0) {
            $passed++
            Write-Host "[PASS] $name" -ForegroundColor Green
        } else {
            $failed++
            Write-Host "[FAIL] $name (exit=$code)" -ForegroundColor Red
            if ($output) {
                $preview = $output
                if ($preview.Length -gt 4000) { $preview = $preview.Substring(0, 4000) + '...' }
                Write-Host ($preview -replace '(?m)^', '       ') -ForegroundColor DarkRed
            }
        }
    }

    Write-Host ("complexity-check tests: {0} passed, {1} failed (filter: {2})" -f $passed, $failed, $Filter)
    if ($failed -gt 0) { $exitCode = 1 }
} finally {
    if ($null -eq $oldWorkspaceEnv) {
        Remove-Item Env:COMPLEXITY_CHECK_TEST_WORKSPACE -ErrorAction SilentlyContinue
    } else {
        $env:COMPLEXITY_CHECK_TEST_WORKSPACE = $oldWorkspaceEnv
    }
    if ($null -eq $oldSkillRootEnv) {
        Remove-Item Env:COMPLEXITY_CHECK_SKILL_ROOT -ErrorAction SilentlyContinue
    } else {
        $env:COMPLEXITY_CHECK_SKILL_ROOT = $oldSkillRootEnv
    }
    Remove-Item -LiteralPath $workspace -Recurse -Force -ErrorAction SilentlyContinue
}

exit $exitCode
