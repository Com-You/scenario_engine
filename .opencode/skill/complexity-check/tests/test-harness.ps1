<#
.SYNOPSIS
    complexity-check テストハーネス自身の検出力テスト。

.DESCRIPTION
    実際の run-tests.ps1 を $env:TEMP へコピーし、そこに壊れたテストを置いて
    「失敗を exit 1 で検出できること」「-Filter が効くこと」
    「作業領域が finally で削除されること」「日本語＋空白パスが扱えること」
    を検証する。コピーを使うため自分自身を再帰実行しない。

.NOTES
    PowerShell 5.1 compatible. This file must keep its UTF-8 BOM.
#>
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'test-helpers.ps1')

$exeName = if ($PSVersionTable.PSEdition -eq 'Core') { 'pwsh' } else { 'powershell' }
$exe = (Get-Command $exeName -ErrorAction SilentlyContinue).Source
if (-not $exe) { $exe = [System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName }
$utf8Bom = New-Object System.Text.UTF8Encoding($true)

$script:failures = @()

function Invoke-Case {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][scriptblock]$Body
    )
    try {
        & $Body
        Write-Host "[PASS] harness: $Name" -ForegroundColor Green
    } catch {
        $script:failures += "$Name : $($_.Exception.Message)"
        Write-Host "[FAIL] harness: $Name ($($_.Exception.Message))" -ForegroundColor Red
    }
}

function Write-ProbeTest {
    param(
        [Parameter(Mandatory = $true)][string]$Directory,
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$Body
    )
    $path = Join-Path $Directory $Name
    [System.IO.File]::WriteAllText($path, ($Body + "`n"), $utf8Bom)
    return $path
}

function Invoke-HarnessCopy {
    param(
        [Parameter(Mandatory = $true)][string]$Directory,
        [string]$Filter = $null
    )
    $runner = Join-Path $Directory 'run-tests.ps1'
    $argsList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $runner)
    if ($Filter) { $argsList += @('-Filter', $Filter) }
    $oldEap = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $raw = & $exe @argsList 2>&1
        if ($null -ne $LASTEXITCODE) { $code = [int]$LASTEXITCODE } else { $code = 1 }
    } finally {
        $ErrorActionPreference = $oldEap
    }
    return [pscustomobject]@{
        ExitCode = $code
        Output   = ($raw | Out-String)
    }
}

function Copy-HarnessInto {
    param([Parameter(Mandatory = $true)][string]$Directory)
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'run-tests.ps1') -Destination (Join-Path $Directory 'run-tests.ps1') -Force
}

# --- 1. assertion helpers themselves fail closed ---
Invoke-Case 'assert helpers fail closed' {
    Assert-Equal -Actual 2 -Expected 2
    Assert-NotEqual -Actual 2 -Expected 3
    Assert-True -Condition $true
    Assert-False -Condition $false
    $msg = Assert-Throws -ScriptBlock { throw 'probe boom' } -MessagePattern '*probe boom*'
    Assert-True ($msg -like '*probe boom*')
    Assert-Throws -ScriptBlock { Assert-Equal 1 2 } -MessagePattern '*Assert-Equal failed*'
    Assert-Throws -ScriptBlock { Assert-True $false } -MessagePattern '*Assert-True failed*'
    Assert-Throws -ScriptBlock { Assert-Throws { Write-Output 'nothing' } } -MessagePattern '*no exception*'
}

# --- 2. BOM of shipped ps1 files + negative BOM case ---
Invoke-Case 'BOM checks' {
    Assert-FileHasBom (Join-Path $PSScriptRoot 'run-tests.ps1')
    Assert-FileHasBom (Join-Path $PSScriptRoot 'test-helpers.ps1')
    Assert-FileHasBom (Join-Path $PSScriptRoot (Join-Path 'fixtures' (Join-Path 'powershell' 'sample.ps1')))
    $ws = New-TestWorkspace -Prefix 'harness-bom'
    try {
        $plain = Join-Path $ws 'plain.txt'
        [System.IO.File]::WriteAllText($plain, 'plain', (New-Object System.Text.UTF8Encoding($false)))
        Assert-Throws -ScriptBlock { Assert-FileHasBom $plain } -MessagePattern '*no UTF-8 BOM*'
    } finally {
        Remove-TestWorkspace -Path $ws
    }
}

# --- 3. four stub kinds are generated under TEMP ---
Invoke-Case 'stub tools generated under TEMP' {
    $ws = New-TestWorkspace -Prefix 'harness-stubs'
    try {
        foreach ($kind in @('ok', 'gte', 'slow', 'broken')) {
            foreach ($format in @('cmd', 'ps1')) {
                $stub = New-StubTool -Kind $kind -Format $format -Workspace $ws
                Assert-True (Test-Path -LiteralPath $stub) "$kind/$format stub exists"
                Assert-Equal ([IO.Path]::GetExtension($stub)) ".$format"
                Assert-True ($stub.StartsWith($env:TEMP, [System.StringComparison]::OrdinalIgnoreCase)) 'stub is under TEMP'
                $text = [System.IO.File]::ReadAllText($stub)
                if ($kind -eq 'slow') {
                    Assert-True ($text -match 'ping|Start-Sleep') 'slow stub sleeps'
                } elseif ($kind -eq 'gte') {
                    Assert-True ($text -match 'json') 'gte stub writes JSON'
                } elseif ($kind -eq 'ok') {
                    Assert-True ($text -match 'json') 'ok stub writes JSON'
                } else {
                    Assert-True ($text -match 'json') 'broken stub writes broken payload'
                }
            }
        }
        $log = Join-Path $ws 'gte-args.txt'
        $gte = New-StubTool -Kind gte -Format ps1 -Workspace $ws -ArgsLogPath $log
        $oldEap = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            $raw = & $exe -NoProfile -ExecutionPolicy Bypass -File $gte --config 'lint.mccabe.max-complexity=3' 2>&1
            $code = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $oldEap
        }
        Assert-Equal $code 0 'gte stub exit code'
        Assert-True (([System.IO.File]::ReadAllText($log)) -match 'max-complexity=3') 'gte stub records argv'
        Assert-True (($raw | Out-String) -match 'C901') 'gte stub emits ruff-shaped JSON'

        $logCmd = Join-Path $ws 'gte-cmd-args.txt'
        $gteCmd = New-StubTool -Kind gte -Format cmd -Workspace $ws -ArgsLogPath $logCmd
        try {
            $ErrorActionPreference = 'Continue'
            $rawCmd = & $gteCmd '--threshold' '3' 2>&1
            $codeCmd = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $oldEap
        }
        Assert-Equal $codeCmd 0 'gte .cmd stub exit code'
        Assert-True ([System.IO.File]::ReadAllText($logCmd) -match 'threshold 3') 'gte .cmd stub records argv'

        $null = New-StubTool -Kind broken -Format cmd -Workspace $ws -Name 'probe-broken'
        $brokenPayload = Join-Path $ws 'probe-broken.json'
        Assert-True ([System.IO.File]::ReadAllText($brokenPayload) -match 'not json') 'broken stub payload is not JSON'
    } finally {
        Remove-TestWorkspace -Path $ws
    }
}

# --- 4. FAIL detection and -Filter (copy of the real runner) ---
Invoke-Case 'runner aggregates PASS/FAIL and honours -Filter' {
    $probeDir = New-TestWorkspace -Prefix 'harness-probe'
    try {
        Copy-HarnessInto -Directory $probeDir
        Write-ProbeTest -Directory $probeDir -Name 'test-probe-pass.ps1' -Body @'
Write-Output 'probe pass'
exit 0
'@
        Write-ProbeTest -Directory $probeDir -Name 'test-probe-fail.ps1' -Body @'
Write-Output 'probe intentional failure'
exit 7
'@

        $all = Invoke-HarnessCopy -Directory $probeDir
        Assert-Equal $all.ExitCode 1 'failed test must produce exit 1'
        Assert-True ($all.Output -match '\[FAIL\] test-probe-fail\.ps1') 'FAIL line present'
        Assert-True ($all.Output -match '\[PASS\] test-probe-pass\.ps1') 'PASS line present'
        Assert-True ($all.Output -match '1 passed, 1 failed') 'summary present'

        $onlyPass = Invoke-HarnessCopy -Directory $probeDir -Filter 'test-probe-pass*'
        Assert-Equal $onlyPass.ExitCode 0 'filter to passing test -> exit 0'
        Assert-True ($onlyPass.Output -match '\[PASS\] test-probe-pass\.ps1') 'filtered PASS present'
        Assert-True ($onlyPass.Output -notmatch 'test-probe-fail') 'filtered-out test not run'

        $onlyFail = Invoke-HarnessCopy -Directory $probeDir -Filter 'test-probe-fail*'
        Assert-Equal $onlyFail.ExitCode 1 'filter to failing test -> exit 1'

        $none = Invoke-HarnessCopy -Directory $probeDir -Filter 'test-probe-nothing*'
        Assert-Equal $none.ExitCode 0 'no matching test -> exit 0'
        Assert-True ($none.Output -match '0 passed, 0 failed') 'empty summary present'
    } finally {
        Remove-TestWorkspace -Path $probeDir
    }
}

# --- 5. workspace lifecycle + Japanese/space path fixture ---
Invoke-Case 'workspace cleanup and Japanese-space path' {
    $probeDir = New-TestWorkspace -Prefix 'harness-ws'
    try {
        Copy-HarnessInto -Directory $probeDir
        $observed = Join-Path $probeDir 'observed.txt'
        $rootPattern = (Join-Path $env:TEMP 'complexity-check-tests\*').Replace("'", "''")
        $body = @'
$observed = '%%OBSERVED%%'
$ws = $env:COMPLEXITY_CHECK_TEST_WORKSPACE
[System.IO.File]::WriteAllText($observed, $ws)
if (-not (Test-Path -LiteralPath $ws)) { exit 3 }
if ($ws -notlike '%%ROOTPATTERN%%') { exit 4 }
exit 0
'@
        $body = $body.Replace('%%OBSERVED%%', $observed.Replace("'", "''")).Replace('%%ROOTPATTERN%%', $rootPattern)
        Write-ProbeTest -Directory $probeDir -Name 'test-probe-ws.ps1' -Body $body

        $wsRun = Invoke-HarnessCopy -Directory $probeDir -Filter 'test-probe-ws*'
        Assert-Equal $wsRun.ExitCode 0 'workspace probe passed'
        $usedWorkspace = [System.IO.File]::ReadAllText($observed).Trim()
        $guid = Split-Path -Leaf $usedWorkspace
        Assert-True ($guid -match '^[0-9a-f]{32}$') 'workspace is <guid> under TEMP root'
        Assert-True (-not (Test-Path -LiteralPath $usedWorkspace)) 'workspace removed after run'

        $jpBody = @'
$src = $env:COMPLEXITY_CHECK_FIXTURE_PATH
if (-not (Test-Path -LiteralPath $src)) { exit 3 }
$dir = Join-Path $env:COMPLEXITY_CHECK_TEST_WORKSPACE '日本語 空白'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$dst = Join-Path $dir 'sample.py'
Copy-Item -LiteralPath $src -Destination $dst -Force
if (-not (Test-Path -LiteralPath $dst)) { exit 4 }
$content = Get-Content -LiteralPath $dst -Raw
if ($content -notmatch 'def ') { exit 5 }
[System.IO.File]::WriteAllText($env:COMPLEXITY_CHECK_JP_MARKER, 'jp path ok')
Write-Output 'jp path ok'
exit 0
'@
        Write-ProbeTest -Directory $probeDir -Name 'test-probe-jp.ps1' -Body $jpBody
        $marker = Join-Path $probeDir 'jp-marker.txt'
        $oldFixtureEnv = $env:COMPLEXITY_CHECK_FIXTURE_PATH
        $oldMarkerEnv = $env:COMPLEXITY_CHECK_JP_MARKER
        $env:COMPLEXITY_CHECK_FIXTURE_PATH = Join-Path $PSScriptRoot (Join-Path 'fixtures' (Join-Path 'paths' (Join-Path '日本語 空白' 'sample.py')))
        $env:COMPLEXITY_CHECK_JP_MARKER = $marker
        try {
            $jpRun = Invoke-HarnessCopy -Directory $probeDir -Filter 'test-probe-jp*'
        } finally {
            if ($null -eq $oldFixtureEnv) {
                Remove-Item Env:COMPLEXITY_CHECK_FIXTURE_PATH -ErrorAction SilentlyContinue
            } else {
                $env:COMPLEXITY_CHECK_FIXTURE_PATH = $oldFixtureEnv
            }
            if ($null -eq $oldMarkerEnv) {
                Remove-Item Env:COMPLEXITY_CHECK_JP_MARKER -ErrorAction SilentlyContinue
            } else {
                $env:COMPLEXITY_CHECK_JP_MARKER = $oldMarkerEnv
            }
        }
        Assert-Equal $jpRun.ExitCode 0 'Japanese-space fixture handled'
        Assert-True ($jpRun.Output -match '\[PASS\] test-probe-jp\.ps1') 'Japanese-space probe recorded PASS'
        Assert-Equal ([System.IO.File]::ReadAllText($marker)) 'jp path ok' 'Japanese-space probe wrote marker'
    } finally {
        Remove-TestWorkspace -Path $probeDir
    }
}

Write-Host ("harness self-check: {0} passed, {1} failed" -f (5 - $script:failures.Count), $script:failures.Count)
if ($script:failures.Count -gt 0) { exit 1 }
exit 0
