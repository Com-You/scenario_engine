<#
.SYNOPSIS
  review-all.ps1 — aggregate verify + scan-secrets + review-* scripts + decision-table coverage
.DESCRIPTION
  Runs verify + scan-secrets + review-* scripts + invisible-char scan + decision-table coverage sequentially (continue on failure), aggregates JSONs into docs/.review-all.json
  -Fast skips dependency audits (A06) and review-architecture; decision-table coverage, review-contract, and invisible-char scan always run
  -NoVerify skips verify.ps1 (pre-commit / ADR-007: keep hooks light; run verify in CI or pre-push)
  -Parallel runs review scripts concurrently (ProjectDir is absolutized; job keys use friendly names)
  -AllowMissing: missing optional detector scripts are SKIP (exit 0) instead of error (exit 2). Default is strict.
  -Exclude <patterns>: Tier1 findings whose file matches are dropped from the aggregate (wildcard match on path and file name; file="" findings are never dropped). Detectors still scan everything; filtering is aggregate-level. Default: no exclusion.
  Persistent config: docs/review-exclude.json in the target project ({ "exclude": ["<wildcard>", ...] }). Loaded automatically and unioned with -Exclude (both apply). Template: docs/templates/review-exclude-template.json. Unparsable config warns and is ignored.
  -ChangedFiles <paths> + [-ChangedGate]: changed-scope breakdown (relative or absolute paths). Without -ChangedGate the exit code is unchanged and only the breakdown is reported. With -ChangedGate the exit code follows changed-scope findings only (file="" findings count as in-scope). Reflux enhancement ik-2026-10-19-agent-engram-review-scope.
  Exit: 0=OK / 1=critical (or warning if -FailOn warning) / 2=error
  Default -FailOn critical: 重大 only (ADR-007). -FailOn warning also fails on 警告.
#>
param(
    [string]$ProjectDir=".",
    [switch]$Fast,
    [switch]$Parallel,
    [switch]$NoVerify,
    [switch]$AllowMissing,
    [ValidateSet("critical","warning")][string]$FailOn="critical",
    [string[]]$Exclude = @(),
    [string[]]$ChangedFiles = @(),
    [switch]$ChangedGate
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$scriptStart = Get-Date
$script:RunId = [guid]::NewGuid().ToString("N").Substring(0, 12)

if (-not (Test-Path -LiteralPath $ProjectDir)) { Write-Host "[NG] ProjectDir not found: $ProjectDir" -ForegroundColor Red; exit 2 }
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
if ($Fast) { Write-Host "[info] -Fast mode: skipping dependency audits (A06) and review-architecture" -ForegroundColor Yellow }
if ($NoVerify) { Write-Host "[info] -NoVerify: skipping verify.ps1 (use CI/pre-push for full test suites)" -ForegroundColor Yellow }
if ($Parallel) { Write-Host "[info] -Parallel mode: running review scripts concurrently" -ForegroundColor Yellow }
if ($AllowMissing) { Write-Host "[info] -AllowMissing: absent detector scripts are SKIP not ERR" -ForegroundColor Yellow }
if ($FailOn -eq "warning") { Write-Host "[info] -FailOn warning: Tier1 警告 also fails the gate" -ForegroundColor Yellow }
Set-Location -LiteralPath $ProjectDir
$harnessRoot = Split-Path -Parent $PSScriptRoot
if (-not $harnessRoot) { $harnessRoot = Join-Path "library" "harness" }
# Resolve ReviewCommon.psm1 (library vs distributed layout: tools/agent/review/ReviewCommon.psm1)
$reviewCommonCandidates = @(
    (Join-Path $PSScriptRoot "ReviewCommon.psm1"),
    (Join-Path $PSScriptRoot (Join-Path "review" "ReviewCommon.psm1")),
    (Join-Path $harnessRoot (Join-Path "review" "ReviewCommon.psm1")),
    (Join-Path "tools\agent\review" "ReviewCommon.psm1"),
    (Join-Path (Join-Path $harnessRoot "scripts") (Join-Path "review" "ReviewCommon.psm1")),
    (Join-Path (Join-Path (Join-Path "library" "harness") "review") "ReviewCommon.psm1"),
    (Join-Path "scripts\review" "ReviewCommon.psm1")
)
$reviewCommonPath = $null
foreach ($c in $reviewCommonCandidates) { if (Test-Path -LiteralPath $c) { $reviewCommonPath = $c; break } }
if (-not $reviewCommonPath) { $reviewCommonPath = $reviewCommonCandidates[0] }
Import-Module $reviewCommonPath -Force
$commonLibCandidates = @(
    (Join-Path $harnessRoot "lib/Common.psm1"),
    (Join-Path (Join-Path $harnessRoot "scripts") "lib/Common.psm1"),
    (Join-Path $PSScriptRoot "../lib/Common.psm1")
)
$commonLibPath = $null
foreach ($c in $commonLibCandidates) { if (Test-Path -LiteralPath $c) { $commonLibPath = $c; break } }
if ($commonLibPath) { Import-Module $commonLibPath -Force }
function Get-PwshExecutableLocal {
    if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { return (Get-PwshExecutable) }
    if (Get-Command pwsh -ErrorAction SilentlyContinue) { return "pwsh" }
    if (Get-Command powershell -ErrorAction SilentlyContinue) { return "powershell" }
    return "powershell"
}
$script:PwshExe = Get-PwshExecutableLocal
$reviewRoot = Split-Path -Parent $reviewCommonPath
if (-not $reviewRoot -or -not (Test-Path -LiteralPath $reviewRoot)) { $reviewRoot = $PSScriptRoot }

$resultAll = New-ReviewResult -Tool "review-all" -RunId $script:RunId
$exitCodes = @{}
$script:detectorStatus = @{}  # name -> ran|skipped|missing|error
$script:skipReasons = @{}

function Resolve-ReviewScriptPath {
    param([Parameter(Mandatory)][string]$Name)
    $candidates = @()
    switch ($Name) {
        "verify" {
            $candidates = @(
                (Join-Path $PSScriptRoot "verify.ps1"),
                (Join-Path $harnessRoot "verify.ps1"),
                (Join-Path "tools\agent" "verify.ps1"),
                (Join-Path (Join-Path $harnessRoot "scripts") "verify.ps1"),
                (Join-Path (Join-Path "library" "harness") "verify.ps1"),
                (Join-Path "scripts" "verify.ps1")
            )
        }
        "scan-secrets" {
            $candidates = @(
                (Join-Path $PSScriptRoot "scan-secrets.ps1"),
                (Join-Path $harnessRoot "scan-secrets.ps1"),
                (Join-Path "tools\agent" "scan-secrets.ps1"),
                (Join-Path (Join-Path $harnessRoot "scripts") "scan-secrets.ps1"),
                (Join-Path (Join-Path "library" "harness") "scan-secrets.ps1"),
                (Join-Path "scripts" "scan-secrets.ps1")
            )
        }
        "invisible-chars" {
            $candidates = @(
                (Join-Path $PSScriptRoot "check-proofread.ps1"),
                (Join-Path $harnessRoot "content\check-proofread.ps1"),
                (Join-Path $harnessRoot "check-proofread.ps1"),
                (Join-Path "tools\agent" "check-proofread.ps1"),
                (Join-Path (Join-Path $harnessRoot "scripts") "check-proofread.ps1"),
                (Join-Path (Join-Path (Join-Path "library" "harness") "content") "check-proofread.ps1"),
                (Join-Path "scripts" "check-proofread.ps1")
            )
        }
        default {
            $candidates = @(
                (Join-Path $PSScriptRoot "$Name.ps1"),
                (Join-Path $reviewRoot "$Name.ps1"),
                (Join-Path "tools\agent" "$Name.ps1"),
                (Join-Path (Join-Path $harnessRoot "scripts") "$Name.ps1"),
                (Join-Path (Join-Path (Join-Path "library" "harness") "review") "$Name.ps1"),
                (Join-Path "scripts" "$Name.ps1")
            )
        }
    }
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) {
            return (Resolve-Path -LiteralPath $c).Path
        }
    }
    return $candidates[0]
}

function Clear-StaleReviewJson {
    param([string]$RelPath)
    if (-not $RelPath) { return }
    $full = Join-Path (Get-Location) $RelPath
    if (Test-Path -LiteralPath $full) {
        Remove-Item -LiteralPath $full -Force -ErrorAction SilentlyContinue
    }
}

function Register-IntentionalSkip {
    param([string]$Name, [string]$Reason)
    Write-Host ""
    Write-Host "==> $Name" -ForegroundColor Cyan
    Write-Host "[SKIP] $Reason" -ForegroundColor Yellow
    $script:exitCodes[$Name] = 0
    $script:detectorStatus[$Name] = "skipped"
    $script:skipReasons[$Name] = $Reason
}

function Invoke-SubScript {
    param([string]$Name, [string]$ScriptPath, [string[]]$ArgsList)
    Write-Host ""
    Write-Host "==> $Name" -ForegroundColor Cyan
    if (-not (Test-Path -LiteralPath $ScriptPath)) {
        Write-Host "[SKIP] $Name not found: $ScriptPath" -ForegroundColor Yellow
        $script:skipReasons[$Name] = "not found: $ScriptPath"
        if ($AllowMissing) {
            $script:exitCodes[$Name] = 0
            $script:detectorStatus[$Name] = "missing"
        } else {
            $script:exitCodes[$Name] = 2
            $script:detectorStatus[$Name] = "error"
            Add-InspectionError -Result $resultAll -Id "missing-detector" -Reason ("$Name not found: $ScriptPath")
        }
        return
    }
    try {
        $out = & $script:PwshExe -NoProfile -ExecutionPolicy Bypass -File $ScriptPath @ArgsList 2>&1
        $code = $LASTEXITCODE
        if ($null -eq $code) { $code = 0 }
        $outStr = @($out | ForEach-Object { "$_" }) -join [Environment]::NewLine
        Write-Host $outStr
        $script:exitCodes[$Name] = $code
        $script:detectorStatus[$Name] = "ran"
        if ($code -eq 2) { Write-Host "[WARN] $Name exit 2 (error)" -ForegroundColor Yellow }
        elseif ($code -eq 1) { Write-Host "[$Name] critical" -ForegroundColor Red }
        else { Write-Host "[$Name] ok" -ForegroundColor Green }
    } catch {
        Write-Host "[WARN] $Name failed: $($_.Exception.Message)" -ForegroundColor Yellow
        $script:exitCodes[$Name] = 2
        $script:detectorStatus[$Name] = "error"
        Add-InspectionError -Result $resultAll -Id "detector-exception" -Reason ("$Name : $($_.Exception.Message)")
    }
}

function Invoke-SubScript-Parallel {
    param(
        [string]$Name,
        [string]$ScriptPath,
        [string[]]$ArgsList
    )
    $job = Start-Job -ScriptBlock {
        param($FriendlyName, $ScriptPath, $ArgsList, $PwshExe, $WorkDir)
        $ErrorActionPreference = "Continue"
        [Console]::OutputEncoding = [Text.Encoding]::UTF8
        Set-Location -LiteralPath $WorkDir
        if (-not (Test-Path -LiteralPath $ScriptPath)) {
            return @{ Name = $FriendlyName; Code = -1; Output = "[SKIP] not found: $ScriptPath"; Missing = $true }
        }
        $out = & $PwshExe -NoProfile -ExecutionPolicy Bypass -File $ScriptPath @ArgsList 2>&1
        $code = $LASTEXITCODE
        $out = @($out | ForEach-Object { "$_" }) -join [Environment]::NewLine
        if ($null -eq $code) { $code = 0 }
        return @{ Name = $FriendlyName; Code = $code; Output = $out; Missing = $false }
    } -ArgumentList $Name, $ScriptPath, $ArgsList, $script:PwshExe, $ProjectDir
    return $job
}

function Wait-And-Collect {
    param([System.Management.Automation.Job[]]$Jobs, [scriptblock]$ResultHandler)
    # ID-keyed pending set: a job leaves the set only AFTER its result is
    # collected. A job that finishes while another job's result is being
    # handled stays pending and is picked up on the next pass, so no result
    # can be silently dropped between two state snapshots.
    $pending = @{}
    foreach ($j in @($Jobs)) {
        if ($null -ne $j) { $pending[$j.Id] = $j }
    }
    while ($pending.Count -gt 0) {
        foreach ($id in @($pending.Keys)) {
            $job = $pending[$id]
            if ($job.State -in @("Completed", "Failed", "Stopped")) {
                $result = Receive-Job -Job $job -Keep
                if ($result -is [System.Array]) { $result = $result | Select-Object -Last 1 }
                & $ResultHandler $result.Name $result.Code $result.Output $result.Missing
                Remove-Job -Job $job -Force -ErrorAction SilentlyContinue
                $pending.Remove($id)
            }
        }
        if ($pending.Count -gt 0) { Start-Sleep -Milliseconds 200 }
    }
}

# JSON paths produced by detectors we may run
$jsonRelByName = @{
    "verify" = (Join-Path "docs" ".verify-last.json")
    "review-security" = (Join-Path "docs" ".review-security.json")
    "review-architecture" = (Join-Path "docs" ".review-architecture.json")
    "review-backend" = (Join-Path "docs" ".review-backend.json")
    "review-contract" = (Join-Path "docs" ".review-contract.json")
    "review-hotspots" = (Join-Path "docs" ".review-hotspots.json")
    "review-terminator" = (Join-Path "docs" ".review-terminator.json")
    "decision-table-coverage" = (Join-Path "docs" ".review-coverage.json")
}

# Resolve script paths once (shared by sequential and parallel)
$verifyPath = Resolve-ReviewScriptPath "verify"
$scanPath = Resolve-ReviewScriptPath "scan-secrets"
$secPath = Resolve-ReviewScriptPath "review-security"
$archPath = Resolve-ReviewScriptPath "review-architecture"
$backPath = Resolve-ReviewScriptPath "review-backend"
$contractPath = Resolve-ReviewScriptPath "review-contract"
$hotspotPath = Resolve-ReviewScriptPath "review-hotspots"
$proofPath = Resolve-ReviewScriptPath "invisible-chars"

# Clear stale JSON for detectors that will actually run (Task 025)
$willRun = @("scan-secrets", "review-security", "review-backend", "review-contract", "review-hotspots", "decision-table-coverage", "review-terminator")
if (-not $NoVerify) { $willRun += "verify" }
if (-not $Fast) { $willRun += "review-architecture" }
foreach ($n in $willRun) {
    if ($jsonRelByName.ContainsKey($n)) { Clear-StaleReviewJson $jsonRelByName[$n] }
}
Clear-StaleReviewJson (Join-Path "docs" ".review-all.json")

$projArgs = @("-ProjectDir", $ProjectDir)

if ($Parallel) {
    Write-Host ""
    Write-Host "[info] Parallel execution mode enabled" -ForegroundColor Yellow

    $scriptsToRun = @()
    if ($NoVerify) {
        Register-IntentionalSkip -Name "verify" -Reason "verify skipped (-NoVerify)"
    } else {
        $scriptsToRun += @{ Name = "verify"; Script = $verifyPath; Args = $projArgs }
    }
    $scriptsToRun += @{ Name = "scan-secrets"; Script = $scanPath; Args = @("-ProjectDir", $ProjectDir, "-All") }
    $secArgs = if ($Fast) { @("-ProjectDir", $ProjectDir, "-Fast") } else { $projArgs }
    $scriptsToRun += @{ Name = "review-security"; Script = $secPath; Args = $secArgs }
    if ($Fast) {
        Register-IntentionalSkip -Name "review-architecture" -Reason "review-architecture skipped in -Fast mode"
    } else {
        $scriptsToRun += @{ Name = "review-architecture"; Script = $archPath; Args = $projArgs }
    }
    $backArgs = if ($Fast) { @("-ProjectDir", $ProjectDir, "-Fast") } else { $projArgs }
    $scriptsToRun += @{ Name = "review-backend"; Script = $backPath; Args = $backArgs }
    $contractArgs = if ($Fast) { @("-ProjectDir", $ProjectDir, "-Fast") } else { $projArgs }
    $scriptsToRun += @{ Name = "review-contract"; Script = $contractPath; Args = $contractArgs }
    $hotspotArgs = if ($Fast) { @("-ProjectDir", $ProjectDir, "-Fast") } else { $projArgs }
    $scriptsToRun += @{ Name = "review-hotspots"; Script = $hotspotPath; Args = $hotspotArgs }

    # review-terminator (T1/T2) - parallel
    # NOTE: 非配布のため不在時は常時 SKIP (上記 sequential 側の注記を参照)。
    $termPath = Resolve-ReviewScriptPath "review-terminator"
    if (Test-Path -LiteralPath $termPath) {
        $termArgs = if ($Fast) { @("-ProjectDir", $ProjectDir, "-Fast") } else { @("-ProjectDir", $ProjectDir) }
        $scriptsToRun += @{ Name = "review-terminator"; Script = $termPath; Args = $termArgs }
    } else {
        Register-IntentionalSkip -Name "review-terminator" -Reason "review-terminator.ps1 not found (repo-local, not distributed)"
    }

    Write-Host ""
    Write-Host ("==> Starting parallel execution of {0} scripts" -f $scriptsToRun.Count) -ForegroundColor Cyan

    $handler = {
        param($Name, $Code, $Output, $Missing)
        if (-not $Name) {
            Write-Host "[WARN] parallel job returned empty name" -ForegroundColor Yellow
            return
        }
        Write-Host ""
        Write-Host "==> $Name" -ForegroundColor Cyan
        Write-Host $Output
        if ($Missing) {
            $script:skipReasons[$Name] = "not found (parallel)"
            if ($AllowMissing) {
                $script:exitCodes[$Name] = 0
                $script:detectorStatus[$Name] = "missing"
            } else {
                $script:exitCodes[$Name] = 2
                $script:detectorStatus[$Name] = "error"
                Add-InspectionError -Result $resultAll -Id "missing-detector" -Reason ("$Name not found")
            }
            return
        }
        if ($null -eq $Code) { $Code = 0 }
        $script:exitCodes[$Name] = $Code
        $script:detectorStatus[$Name] = "ran"
        if ($Code -eq 2) { Write-Host "[WARN] $Name exit 2 (error)" -ForegroundColor Yellow }
        elseif ($Code -eq 1) { Write-Host "[$Name] critical" -ForegroundColor Red }
        else { Write-Host "[$Name] ok" -ForegroundColor Green }
    }

    $jobs = @()
    foreach ($s in $scriptsToRun) {
        $jobs += Invoke-SubScript-Parallel -Name $s.Name -ScriptPath $s.Script -ArgsList $s.Args
    }
    $null = Wait-And-Collect -Jobs $jobs -ResultHandler $handler

} else {
    if ($NoVerify) {
        Register-IntentionalSkip -Name "verify" -Reason "verify skipped (-NoVerify)"
    } else {
        Invoke-SubScript -Name "verify" -ScriptPath $verifyPath -ArgsList $projArgs
    }

    Invoke-SubScript -Name "scan-secrets" -ScriptPath $scanPath -ArgsList @("-ProjectDir", $ProjectDir, "-All")

    if ($Fast) {
        Invoke-SubScript -Name "review-security" -ScriptPath $secPath -ArgsList @("-ProjectDir", $ProjectDir, "-Fast")
    } else {
        Invoke-SubScript -Name "review-security" -ScriptPath $secPath -ArgsList $projArgs
    }

    if ($Fast) {
        Register-IntentionalSkip -Name "review-architecture" -Reason "review-architecture skipped in -Fast mode"
    } else {
        Invoke-SubScript -Name "review-architecture" -ScriptPath $archPath -ArgsList $projArgs
    }

    if ($Fast) {
        Invoke-SubScript -Name "review-backend" -ScriptPath $backPath -ArgsList @("-ProjectDir", $ProjectDir, "-Fast")
    } else {
        Invoke-SubScript -Name "review-backend" -ScriptPath $backPath -ArgsList $projArgs
    }

    if ($Fast) {
        Invoke-SubScript -Name "review-contract" -ScriptPath $contractPath -ArgsList @("-ProjectDir", $ProjectDir, "-Fast")
    } else {
        Invoke-SubScript -Name "review-contract" -ScriptPath $contractPath -ArgsList $projArgs
    }

    if ($Fast) {
        Invoke-SubScript -Name "review-hotspots" -ScriptPath $hotspotPath -ArgsList @("-ProjectDir", $ProjectDir, "-Fast")
    } else {
        Invoke-SubScript -Name "review-hotspots" -ScriptPath $hotspotPath -ArgsList $projArgs
    }

    # 7. review-terminator (T1: runtime import failures / T2: 偽装緑)
    # NOTE: terminator はこのリポジトリ専用で非配布のため、不在時は AllowMissing によらず
    # 常時 SKIP とする (配布先プロジェクトの review-all を壊さないため)。
    $termPath = Resolve-ReviewScriptPath "review-terminator"
    if (Test-Path -LiteralPath $termPath) {
        if ($Fast) {
            Invoke-SubScript -Name "review-terminator" -ScriptPath $termPath -ArgsList @("-ProjectDir", $ProjectDir, "-Fast")
        } else {
            Invoke-SubScript -Name "review-terminator" -ScriptPath $termPath -ArgsList @("-ProjectDir", $ProjectDir)
        }
    } else {
        Write-Host ""
        Write-Host "==> review-terminator" -ForegroundColor Cyan
        Write-Host "[SKIP] review-terminator.ps1 not found (repo-local detector, not distributed)" -ForegroundColor Yellow
        $script:skipReasons["review-terminator"] = "review-terminator.ps1 not found (repo-local, not distributed)"
        $exitCodes["review-terminator"] = 0
        $script:detectorStatus["review-terminator"] = "missing"
    }
}

# 7. invisible-char scan (detect-only; always)
if (Test-Path -LiteralPath $proofPath) {
    Invoke-SubScript -Name "invisible-chars" -ScriptPath $proofPath -ArgsList @("-TargetPath", $ProjectDir, "-InvisibleOnly")
} else {
    Write-Host ""
    Write-Host "==> invisible-chars (check-proofread -InvisibleOnly)" -ForegroundColor Cyan
    Write-Host "[SKIP] check-proofread.ps1 not found — invisible-char scan skipped" -ForegroundColor Yellow
    $script:skipReasons["invisible-chars"] = "check-proofread.ps1 not found"
    if ($AllowMissing) {
        $exitCodes["invisible-chars"] = 0
        $script:detectorStatus["invisible-chars"] = "missing"
    } else {
        $exitCodes["invisible-chars"] = 2
        $script:detectorStatus["invisible-chars"] = "error"
        Add-InspectionError -Result $resultAll -Id "missing-detector" -Reason "check-proofread.ps1 not found"
    }
}

Write-Host ""
Write-Host "==> decision-table-coverage" -ForegroundColor Cyan
$coverageResult = New-ReviewResult -Tool "decision-table-coverage" -RunId $script:RunId
$coverageExit = 0
try {
    $dtFiles = @()
    if (Test-Path -LiteralPath "docs") {
        $dtFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue -LiteralPath "docs" -Filter "*decision-table*.md" |
            Where-Object { $_.FullName -notmatch '[/\\]docs[/\\]templates([/\\]|$)' })
        $extraRoots = @((Join-Path "docs" "design"), (Join-Path "docs" "spec"))
        foreach ($er in $extraRoots) {
            if (Test-Path -LiteralPath $er) {
                $extra = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue -LiteralPath $er -Filter "*decision-table*.md" |
                    Where-Object { $_.FullName -notmatch '[/\\]docs[/\\]templates([/\\]|$)' })
                foreach ($e in $extra) { if ($dtFiles -notcontains $e) { $dtFiles += $e } }
            }
        }
        $dtFiles = @($dtFiles | Sort-Object FullName -Unique)
    }
    if ($dtFiles.Count -eq 0) {
        Write-Host "[SKIP] decision-table-coverage — no decision table file (*decision-table*.md) found" -ForegroundColor Yellow
        Add-InspectionSkip -Result $coverageResult -Id "no-decision-table" -Reason "no *decision-table*.md under docs/"
        $coverageExit = 0
        $script:detectorStatus["decision-table-coverage"] = "skipped"
        $script:skipReasons["decision-table-coverage"] = "no decision table file"
    } else {
        Write-Host ("[info] Found {0} decision table file(s)" -f $dtFiles.Count) -ForegroundColor Cyan
        $tcIds = New-Object System.Collections.Generic.HashSet[string]
        $idToFile = @{}
        foreach ($f in $dtFiles) {
            $rel = $f.FullName.Substring((Get-Location).Path.Length + 1) -replace '\\','/'
            $text = $null; try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
            $matches = [regex]::Matches($text, '\bTC-\d+\b')
            foreach ($m in $matches) {
                $id = $m.Value
                if ($tcIds.Add($id)) { $idToFile[$id] = $rel }
            }
        }
        $uniqueIds = @($tcIds | Sort-Object)
        if ($uniqueIds.Count -eq 0) {
            Write-Host "[SKIP] decision-table-coverage — no TC- IDs found in decision tables (expected format TC-01)" -ForegroundColor Yellow
            Add-InspectionSkip -Result $coverageResult -Id "no-tc-ids" -Reason "no TC- IDs in decision tables"
            $coverageExit = 0
            $script:detectorStatus["decision-table-coverage"] = "skipped"
        } else {
            Write-Host ("[info] TC IDs: {0}" -f ($uniqueIds -join ", ")) -ForegroundColor Cyan
            $allFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
                $_.FullName -notmatch '[/\\](\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|dist|build|\.next|coverage)([/\\]|$)'
            })
            $testFiles = @($allFiles | Where-Object {
                $n = $_.Name
                $p = $_.FullName -replace '\\','/'
                ($n -match '\.test\.' -or $n -match '\.spec\.' -or $n -match '_test\.' -or $n -match '^test_' -or $n -match 'Test\.' -or $n -match '_tests\.' -or $p -match '/tests?/' -or $p -match '/__tests__/')
            })
            if ($testFiles.Count -eq 0) {
                Write-Host "[info] No test files matched; treating all TC IDs as uncovered (no source fallback)" -ForegroundColor Yellow
            } else {
                Write-Host ("[info] Scanning {0} test file(s) for TC coverage" -f $testFiles.Count) -ForegroundColor Cyan
            }
            $coveredIds = @{}
            foreach ($tf in @($testFiles)) {
                if ($tf.Length -gt 1MB) { continue }
                try {
                    $txt = [System.IO.File]::ReadAllText($tf.FullName)
                    foreach ($id in @($uniqueIds)) {
                        $idStr = [string]$id
                        if ($txt.IndexOf($idStr, [StringComparison]::OrdinalIgnoreCase) -ge 0) {
                            $coveredIds[$idStr] = $true
                        }
                    }
                } catch {}
            }
            $uncovered = @()
            foreach ($id in @($uniqueIds)) {
                $idStr = [string]$id
                if ($coveredIds.ContainsKey($idStr)) { continue }
                $uncovered += $id
                $srcFile = $idToFile[$id]
                Add-Tier1Finding -Result $coverageResult -Id "coverage-decision-table" -Severity "警告" -File $srcFile -Line 0 -Detail ("決定表列 $id に対応するテストが見つからない (grep TC-ID not found in tests)")
            }
            if ($uncovered.Count -gt 0) {
                Write-Host ("[WARN] decision-table-coverage uncovered: {0}" -f ($uncovered -join ", ")) -ForegroundColor Yellow
            } else {
                Write-Host "[OK] decision-table-coverage all TC IDs covered" -ForegroundColor Green
            }
            $script:detectorStatus["decision-table-coverage"] = "ran"
        }
    }
    $covOutPath = Join-Path (Get-Location) (Join-Path "docs" ".review-coverage.json")
    $wrote = Save-ReviewJson -Result $coverageResult -Path $covOutPath -FailOn $FailOn
    if (-not $wrote) {
        Add-InspectionError -Result $coverageResult -Id "json-write" -Reason "failed to write .review-coverage.json"
        $coverageExit = 2
        $script:detectorStatus["decision-table-coverage"] = "error"
    } else {
        Write-ReviewSummary -Result $coverageResult -FailOn $FailOn
        $coverageExit = Get-ExitCode -Result $coverageResult -FailOn $FailOn
    }
} catch {
    Write-Host ("[WARN] decision-table-coverage failed: {0}" -f $_.Exception.Message) -ForegroundColor Yellow
    $coverageExit = 2
    $script:detectorStatus["decision-table-coverage"] = "error"
}
$exitCodes["decision-table-coverage"] = $coverageExit

# --- aggregate JSONs (only for detectors that ran this session) ---
$aggregate = [pscustomobject]@{
    tool = "review-all"
    at = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    runId = $script:RunId
    subResults = @{}
    summary = @{}
    scope = $null
    tier1 = @()
    tier2_candidates = @()
    exitCode = 0
    meta = $resultAll.meta
}

$jsonFiles = @{
    "verify" = (Join-Path "docs" ".verify-last.json")
    "review-security" = (Join-Path "docs" ".review-security.json")
    "review-architecture" = (Join-Path "docs" ".review-architecture.json")
    "review-backend" = (Join-Path "docs" ".review-backend.json")
    "review-contract" = (Join-Path "docs" ".review-contract.json")
    "review-hotspots" = (Join-Path "docs" ".review-hotspots.json")
    "review-terminator" = (Join-Path "docs" ".review-terminator.json")
    "decision-table-coverage" = (Join-Path "docs" ".review-coverage.json")
}

$rejectedStale = @()
foreach ($k in $jsonFiles.Keys) {
    $status = $script:detectorStatus[$k]
    if ($status -ne "ran" -and $k -ne "decision-table-coverage") { continue }
    if ($k -eq "decision-table-coverage" -and $status -eq "skipped") { continue }
    if ($status -eq "skipped" -or $status -eq "missing") { continue }
    $p = $jsonFiles[$k]
    if (-not $p) { continue }
    $full = Join-Path (Get-Location) $p
    if (-not (Test-Path -LiteralPath $full)) {
        if ($status -eq "ran") {
            $rejectedStale += [pscustomobject]@{ detector = $k; reason = "JSON missing after run (write failed or crash)" }
            if ($exitCodes.ContainsKey($k) -and $exitCodes[$k] -eq 0) {
                $exitCodes[$k] = 2
            }
            Add-InspectionError -Result $resultAll -Id "stale-or-missing-json" -Reason ("$k produced no JSON")
        }
        continue
    }
    try {
        $j = Get-Content -Raw -LiteralPath $full | ConvertFrom-Json -ErrorAction Stop
        $aggregate.subResults[$k] = $j
        if ($j.tier1) { $aggregate.tier1 += @($j.tier1) }
        if ($j.tier2_candidates) { $aggregate.tier2_candidates += @($j.tier2_candidates) }
    } catch {
        Write-Host "[WARN] Failed to parse $p : $($_.Exception.Message)" -ForegroundColor Yellow
        $rejectedStale += [pscustomobject]@{ detector = $k; reason = $_.Exception.Message }
        $exitCodes[$k] = 2
    }
}

# synthetics + gate
Add-ReviewAllSyntheticFindings -Aggregate $aggregate -ExitCodes $exitCodes
if ($resultAll.meta.inspection_status -eq "failed") {
    # ensure error exit surfaces
    if (-not ($exitCodes.Values -contains 2)) {
        $exitCodes["_inspection"] = 2
    }
}
# --- scope: -Exclude / -ChangedFiles / -ChangedGate (reflux enhancement ik-2026-10-19-agent-engram-review-scope) ---
# Aggregate-level only: detectors still scan everything, so defaults are unchanged.
function Test-ReviewExcludeMatch {
    param([string]$FilePath, [string[]]$Patterns)
    if (-not $FilePath) { return $false }
    $norm = (($FilePath -replace '\\', '/').Trim()).TrimStart('/')
    if (-not $norm) { return $false }
    $leaf = Split-Path -Leaf $norm
    foreach ($pat in @($Patterns)) {
        if (-not $pat) { continue }
        $p = (($pat -replace '\\', '/').Trim()).TrimStart('/')
        if (-not $p) { continue }
        if ($norm -like $p) { return $true }
        if ($leaf -and ($leaf -like $p)) { return $true }
    }
    return $false
}

function Test-ReviewChangedMatch {
    param([string]$FilePath, [string[]]$ChangedList, [string]$ProjectDir)
    if (-not $FilePath) { return $true }
    $norm = (($FilePath -replace '\\', '/').Trim()).TrimStart('/')
    if (-not $norm) { return $true }
    $leaf = Split-Path -Leaf $norm
    $base = (($ProjectDir -replace '\\', '/').Trim()).TrimEnd('/')
    foreach ($c in @($ChangedList)) {
        if (-not $c) { continue }
        $n = (([string]$c -replace '\\', '/').Trim()).TrimStart('/')
        if (-not $n) { continue }
        if ($n.StartsWith($base + '/', [StringComparison]::OrdinalIgnoreCase)) {
            $n = $n.Substring($base.Length).TrimStart('/')
        } elseif ([string]$n -ieq [string]$base) {
            continue
        }
        if ($n -notmatch '/') {
            if ($leaf -and ([string]$leaf -ieq [string]$n)) { return $true }
        } else {
            if ([string]$norm -ieq [string]$n) { return $true }
            if ($norm.EndsWith('/' + $n, [StringComparison]::OrdinalIgnoreCase)) { return $true }
        }
    }
    return $false
}

$script:excludedTier1Count = 0
$script:configExclude = @()
$script:configExcludePath = ""
$cfgPath = Join-Path $ProjectDir (Join-Path "docs" "review-exclude.json")
if (Test-Path -LiteralPath $cfgPath) {
    $script:configExcludePath = $cfgPath
    try {
        $cfg = Get-Content -LiteralPath $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json -ErrorAction Stop
        $cfgList = @()
        if ($null -ne $cfg.exclude) { $cfgList = @($cfg.exclude) }
        foreach ($p in $cfgList) {
            if ($p -and ([string]$p).Trim()) { $script:configExclude += [string]$p }
        }
        Write-Host ("[info] review-exclude.json: {0} pattern(s) loaded" -f $script:configExclude.Count) -ForegroundColor Cyan
    } catch {
        Write-Host ("[WARN] review-exclude.json parse failed, ignoring config: {0}" -f $_.Exception.Message) -ForegroundColor Yellow
    }
}
$script:effectiveExclude = @(@($Exclude) + @($script:configExclude) | Where-Object { $_ } | Select-Object -Unique)
if (@($script:effectiveExclude).Count -gt 0) {
    $kept = @()
    foreach ($f in @($aggregate.tier1)) {
        if (Test-ReviewExcludeMatch -FilePath ([string]$f.file) -Patterns $script:effectiveExclude) { $script:excludedTier1Count++ }
        else { $kept += $f }
    }
    $aggregate.tier1 = $kept
    if ($script:excludedTier1Count -gt 0) {
        Write-Host ("[info] Exclude: dropped {0} Tier1 finding(s) from aggregate (cli {1} + config {2})" -f $script:excludedTier1Count, @($Exclude).Count, $script:configExclude.Count) -ForegroundColor Yellow
    }
}

$script:changedMode = (@($ChangedFiles).Count -gt 0)
$script:changedTier1 = @()
$script:outOfScopeTier1 = @()
if ($script:changedMode) {
    foreach ($f in @($aggregate.tier1)) {
        if (Test-ReviewChangedMatch -FilePath ([string]$f.file) -ChangedList $ChangedFiles -ProjectDir $ProjectDir) { $script:changedTier1 += $f }
        else { $script:outOfScopeTier1 += $f }
    }
    $cc = @($script:changedTier1 | Where-Object { $_.severity -eq "重大" }).Count
    $cw = @($script:changedTier1 | Where-Object { $_.severity -eq "警告" }).Count
    Write-Host ("[info] changed-scope: Tier1 changed {0} (critical {1} / warning {2}) | out-of-scope {3}" -f $script:changedTier1.Count, $cc, $cw, $script:outOfScopeTier1.Count) -ForegroundColor Cyan
    if ($ChangedGate) {
        Write-Host "[info] -ChangedGate: exit code follows changed-scope findings only" -ForegroundColor Yellow
    }
} elseif ($ChangedGate) {
    Write-Host "[WARN] -ChangedGate without -ChangedFiles: ignored (normal gate applies)" -ForegroundColor Yellow
}

$aggregate.scope = [pscustomobject]@{
    excludePatterns = @($script:effectiveExclude)
    cliExclude = @($Exclude).Count
    configPath = $script:configExcludePath
    configExclude = @($script:configExclude).Count
    excludedTier1 = $script:excludedTier1Count
    changedMode = [bool]$script:changedMode
    changedGate = ([bool]$ChangedGate -and [bool]$script:changedMode)
    changedTier1 = @($script:changedTier1).Count
    changedCritical = @($script:changedTier1 | Where-Object { $_.severity -eq "重大" }).Count
    changedWarning = @($script:changedTier1 | Where-Object { $_.severity -eq "警告" }).Count
    outOfScopeTier1 = @($script:outOfScopeTier1).Count
    changedFiles = @($ChangedFiles)
}

if ($script:changedMode -and $ChangedGate) {
    $changedAgg = [pscustomobject]@{ tier1 = @($script:changedTier1); meta = $resultAll.meta }
    $changedGateCode = Get-ExitCode -Result $changedAgg -FailOn $FailOn
    $hasError = @($exitCodes.Keys | Where-Object { $exitCodes[$_] -eq 2 }).Count -gt 0
    if ($changedGateCode -eq 1) { $aggregate.exitCode = 1 }
    elseif ($hasError) { $aggregate.exitCode = 2 }
    else { $aggregate.exitCode = 0 }
} else {
    $aggregate.exitCode = Get-ReviewAllExitCode -Aggregate $aggregate -ExitCodes $exitCodes -FailOn $FailOn
}
$aggregate.meta = $resultAll.meta

$aggregate.summary = [pscustomobject]@{
    totalTier1 = $aggregate.tier1.Count
    totalTier2 = $aggregate.tier2_candidates.Count
    critical = @($aggregate.tier1 | Where-Object { $_.severity -eq "重大" }).Count
    warning = @($aggregate.tier1 | Where-Object { $_.severity -eq "警告" }).Count
    subExitCodes = $exitCodes
    detectorStatus = $script:detectorStatus
    skipReasons = $script:skipReasons
    rejectedStale = $rejectedStale
}

$outPath = Join-Path (Get-Location) (Join-Path "docs" ".review-all.json")
try {
    $dir = Split-Path -Parent $outPath
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    $json = $aggregate | ConvertTo-Json -Depth 8
    [System.IO.File]::WriteAllText($outPath, $json, (New-Object System.Text.UTF8Encoding($true)))
    Write-Host ""
    Write-Host "Saved $outPath" -ForegroundColor Cyan
} catch {
    Write-Host "[WARN] Failed to save aggregate: $($_.Exception.Message)" -ForegroundColor Yellow
    if ($aggregate.exitCode -eq 0) { $aggregate.exitCode = 2 }
}

Write-Host ""
Write-Host "========== Review All Summary ==========" -ForegroundColor Cyan
Write-Host ("Tier1 total: {0} (critical {1} / warning {2}) | Tier2: {3}" -f $aggregate.summary.totalTier1, $aggregate.summary.critical, $aggregate.summary.warning, $aggregate.summary.totalTier2)
foreach ($k in @($exitCodes.Keys | Sort-Object)) {
    $c = $exitCodes[$k]
    $label = if ($c -eq 0) { "[OK]" } elseif ($c -eq 1) { "[NG]" } else { "[ERR]" }
    $st = $script:detectorStatus[$k]
    Write-Host ("  {0} {1} : exit {2} ({3})" -f $label, $k, $c, $st)
}
$hardErrorSkips = @($script:detectorStatus.Keys | Where-Object { $script:detectorStatus[$_] -eq "error" }).Count
$allPassedOrIntentional = ($hardErrorSkips -eq 0) -and ($aggregate.exitCode -eq 0)
if ($aggregate.exitCode -eq 1) {
    if ($aggregate.summary.critical -gt 0) { Write-Host "[NG] Critical findings" -ForegroundColor Red }
    else { Write-Host "[NG] Warning findings (FailOn=warning)" -ForegroundColor Red }
}
elseif ($aggregate.exitCode -eq 2) { Write-Host "[ERR] Errors" -ForegroundColor Yellow }
elseif ($aggregate.summary.warning -gt 0) { Write-Host "[WARN] Warnings exist (not a gate fail unless -FailOn warning)" -ForegroundColor Yellow }
elseif ($allPassedOrIntentional) { Write-Host "[OK] All clear" -ForegroundColor Green }
else { Write-Host "[OK] No gate findings (some detectors skipped)" -ForegroundColor Green }

$elapsed = (Get-Date) - $scriptStart
Write-Host ("Execution time: {0:N1}s" -f $elapsed.TotalSeconds) -ForegroundColor Cyan
if ($Fast) { Write-Host "[info] Fast mode completed" -ForegroundColor Yellow }
if ($NoVerify) { Write-Host "[info] NoVerify: verify.ps1 was not run" -ForegroundColor Yellow }

exit $aggregate.exitCode
