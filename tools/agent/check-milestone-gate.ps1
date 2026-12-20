<#
.SYNOPSIS
  check-milestone-gate.ps1 - 長期自律タスクのマイルストーン出口機械ゲート
.DESCRIPTION
  単体完結・Common.psm1 非依存・PS 5.1 / pwsh 7+ 両対応。
  5 項目を fail-closed で検査し、1 つでも NG があれば exit 1 を返す:
    1. program-spec の存在と status: approved
    2. 対象マイルストーンのタスクに todo / in_progress が 0 件
    3. verify.ps1 (+ 任意で acceptance=on / web-ui=on) が exit 0
    4. 独立パネル証拠 JSON (MinReviewers 人以上・全員 OK・証拠必須)
    5. docs/ および summary.md に予期しないハングル文字混入がないこと
.EXAMPLE
  powershell -File tools/agent/check-milestone-gate.ps1 -Milestone M3 -PanelEvidence docs/loop/m3-panel.json -RequireAcceptance -RequireWebUI
#>
param(
    [string]$ProjectDir = "",
    [Parameter(Mandatory = $true)]
    [string]$Milestone,
    [string]$ProgramSpec = "",
    [string]$TasksDir = "",
    [string]$PanelEvidence = "",
    [int]$MinReviewers = 3,
    [switch]$RequireWebUI,
    [switch]$RequireAcceptance,
    [switch]$RequireSeparatedReview,
    [switch]$RequireReadme,
    [switch]$SkipVerify,
    [string]$JsonOut = ""
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$projRoot = if ($ProjectDir) { (Resolve-Path -LiteralPath $ProjectDir).ProviderPath } else { (Get-Location).Path }
$psExe = if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } elseif ($env:OS -eq "Windows_NT") { "powershell" } else { "pwsh" }

$checks = New-Object System.Collections.Generic.List[object]
function Add-GateCheck {
    param([string]$Id, [bool]$Passed, [string]$Detail)
    $status = if ($Passed) { "OK" } else { "NG" }
    $color = if ($Passed) { "Green" } else { "Red" }
    $script:checks.Add([pscustomobject]@{ id = $Id; status = $status; passed = $Passed; detail = $Detail }) | Out-Null
    Write-Host ("[{0}] {1}: {2}" -f $status, $Id, $Detail) -ForegroundColor $color
}

# 1. program-spec approved check
$specPath = $ProgramSpec
if (-not $specPath) {
    $loopDir = Join-Path (Join-Path $projRoot "docs") "loop"
    if (Test-Path -LiteralPath $loopDir) {
        $cand = Get-ChildItem -LiteralPath $loopDir -Filter "*-program.md" -File -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($cand) { $specPath = $cand.FullName }
    }
}
$specOk = $false
$specDetail = "program-spec not found"
if ($specPath -and (Test-Path -LiteralPath $specPath)) {
    $rawSpec = [IO.File]::ReadAllText($specPath, [Text.Encoding]::UTF8)
    if ($rawSpec -match '(?s)\A---\r?\n(.*?)\r?\n---') {
        $fm = $Matches[1]
        if ($fm -match '(?m)^status:\s*approved\b') {
            $specOk = $true
            $specDetail = ("approved ({0})" -f ([IO.Path]::GetFileName($specPath)))
        } else {
            $specDetail = "program-spec status is not approved"
        }
    } else {
        $specDetail = "program-spec frontmatter missing"
    }
}
Add-GateCheck -Id "program-spec-approved" -Passed $specOk -Detail $specDetail

# 2. tasks completion check for target milestone
$tDir = if ($TasksDir) { $TasksDir } else { Join-Path (Join-Path $projRoot "docs") "tasks" }
$openTasks = New-Object System.Collections.Generic.List[string]
$scannedTasks = 0
if (Test-Path -LiteralPath $tDir) {
    foreach ($tf in (Get-ChildItem -LiteralPath $tDir -Recurse -Filter "*.md" -File -ErrorAction SilentlyContinue)) {
        if ($tf.Name -ieq "README.md" -or $tf.Name -like "ROADMAP*.md") { continue }
        $relT = $tf.FullName.Substring($tDir.Length).TrimStart('\', '/') -replace '\\', '/'
        if ($relT -match '^archive/') { continue }
        $rawT = [IO.File]::ReadAllText($tf.FullName, [Text.Encoding]::UTF8)
        if ($rawT -notmatch '(?s)\A---\r?\n(.*?)\r?\n---') { continue }
        $fmT = $Matches[1]
        if ($fmT -match '(?m)^milestone:\s*(.+)$') {
            $mVal = $Matches[1].Trim()
            if ($mVal -and $mVal -ne $Milestone) { continue }
        }
        if ($fmT -match '(?m)^status:\s*(todo|in_progress)\b') {
            $openTasks.Add($tf.Name) | Out-Null
        }
        $scannedTasks++
    }
}
$tasksOk = ($openTasks.Count -eq 0)
$tasksDetail = if ($tasksOk) { "0 open tasks for $Milestone (scanned=$scannedTasks)" } else { ("open tasks remain: {0}" -f ($openTasks -join ", ")) }
Add-GateCheck -Id "milestone-tasks-done" -Passed $tasksOk -Detail $tasksDetail

# 3. verify.ps1 + optional acceptance / web-ui plugins
if ($SkipVerify) {
    Add-GateCheck -Id "verify-gate" -Passed $true -Detail "skipped by -SkipVerify"
} else {
    $vPath = Join-Path (Join-Path (Join-Path $projRoot "tools") "agent") "verify.ps1"
    if (-not (Test-Path -LiteralPath $vPath)) {
        $vPath = Join-Path (Join-Path (Join-Path $projRoot "library") "harness") "verify.ps1"
    }
    if (-not (Test-Path -LiteralPath $vPath)) {
        Add-GateCheck -Id "verify-gate" -Passed $false -Detail "verify.ps1 not found"
    } else {
        $plugOverrides = New-Object System.Collections.Generic.List[string]
        if ($RequireAcceptance) { $plugOverrides.Add("acceptance=on") | Out-Null }
        if ($RequireWebUI) { $plugOverrides.Add("web-ui=on") | Out-Null }
        $vArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $vPath)
        if ($plugOverrides.Count -gt 0) {
            $vArgs += @("-SetPlugin", ($plugOverrides -join ","))
        }
        Push-Location -LiteralPath $projRoot
        try {
            $vOut = & $psExe @vArgs 2>&1 | Out-String
            $vEc = [int]$LASTEXITCODE
        } finally {
            Pop-Location
        }
        $vOk = ($vEc -eq 0)
        Add-GateCheck -Id "verify-gate" -Passed $vOk -Detail ("verify exit={0} plugins=[{1}]" -f $vEc, ($plugOverrides -join ","))
    }
}

# 4. Independent panel evidence check
$panelOk = $false
$panelDetail = "PanelEvidence not provided or missing"
if ($PanelEvidence -and (Test-Path -LiteralPath $PanelEvidence)) {
    try {
        $pObj = ([IO.File]::ReadAllText($PanelEvidence, [Text.Encoding]::UTF8) | ConvertFrom-Json)
        $revs = @($pObj.reviewers)
        $sep = $true
        if ($pObj.PSObject.Properties["separated_review"]) {
            $sep = [bool]$pObj.separated_review
        }
        if ($RequireSeparatedReview -and (-not $sep)) {
            $panelDetail = "separated_review must be true when -RequireSeparatedReview is specified"
        } elseif ($revs.Count -lt $MinReviewers) {
            $panelDetail = ("reviewers={0} < min={1}" -f $revs.Count, $MinReviewers)
        } else {
            $badRev = New-Object System.Collections.Generic.List[string]
            foreach ($rv in $revs) {
                $role = if ($rv.PSObject.Properties["role"]) { [string]$rv.role } else { "unknown" }
                $verd = if ($rv.PSObject.Properties["verdict"]) { ([string]$rv.verdict).Trim().ToUpperInvariant() } else { "" }
                $ev = if ($rv.PSObject.Properties["evidence"]) { ([string]$rv.evidence).Trim() } else { "" }
                if ($verd -ne "OK") {
                    $badRev.Add(("{0}:verdict={1}" -f $role, $verd)) | Out-Null
                } elseif ([string]::IsNullOrWhiteSpace($ev)) {
                    $badRev.Add(("{0}:empty-evidence" -f $role)) | Out-Null
                } elseif (-not $sep -and ($ev -notmatch ':\d+|test|passed|exit\s*0')) {
                    $badRev.Add(("{0}:same-context-needs-file-line-evidence" -f $role)) | Out-Null
                }
            }
            if ($badRev.Count -eq 0) {
                $panelOk = $true
                $sepNote = if ($sep) { "separated=True" } else { "separated=False; same-context self-review" }
                $panelDetail = ("{0} reviewers all OK ({1})" -f $revs.Count, $sepNote)
            } else {
                $panelDetail = ("panel failed: {0}" -f ($badRev -join "; "))
            }
        }
    } catch {
        $panelDetail = ("panel JSON parse error: {0}" -f $_.Exception.Message)
    }
}
Add-GateCheck -Id "independent-panel-evidence" -Passed $panelOk -Detail $panelDetail

# 5. Document hygiene (unexpected Hangul characters in docs/ and summary.md)
$hygieneHits = New-Object System.Collections.Generic.List[string]
$scanTargets = New-Object System.Collections.Generic.List[string]
$docsDir = Join-Path $projRoot "docs"
if (Test-Path -LiteralPath $docsDir) {
    foreach ($df in (Get-ChildItem -LiteralPath $docsDir -Recurse -Filter "*.md" -File -ErrorAction SilentlyContinue)) {
        $scanTargets.Add($df.FullName) | Out-Null
    }
}
$sumPath = Join-Path $projRoot "summary.md"
if (Test-Path -LiteralPath $sumPath) { $scanTargets.Add($sumPath) | Out-Null }

foreach ($st in $scanTargets) {
    $txt = [IO.File]::ReadAllText($st, [Text.Encoding]::UTF8)
    if ($txt -match '[\uAC00-\uD7A3]') {
        $relS = $st.Substring($projRoot.Length).TrimStart('\', '/') -replace '\\', '/'
        $hygieneHits.Add($relS) | Out-Null
    }
}
$hygOk = ($hygieneHits.Count -eq 0)
$hygDetail = if ($hygOk) { "0 unexpected Hangul hits (scanned=$($scanTargets.Count))" } else { ("Hangul detected in: {0}" -f ($hygieneHits -join ", ")) }
Add-GateCheck -Id "doc-hygiene" -Passed $hygOk -Detail $hygDetail

# 6. Optional root README.md presence check
if ($RequireReadme) {
    $readmePath = Join-Path $projRoot "README.md"
    $readmeOk = $false
    $readmeDetail = "README.md missing or empty"
    if (Test-Path -LiteralPath $readmePath -PathType Leaf) {
        $readmeRaw = [IO.File]::ReadAllText($readmePath, [Text.Encoding]::UTF8)
        if (-not [string]::IsNullOrWhiteSpace($readmeRaw)) {
            $readmeOk = $true
            $readmeDetail = "README.md present"
        }
    }
    Add-GateCheck -Id "readme-present" -Passed $readmeOk -Detail $readmeDetail
}

$failedCount = @($checks | Where-Object { -not $_.passed }).Count
$overall = ($failedCount -eq 0)

if ($JsonOut) {
    $outObj = [ordered]@{
        milestone = $Milestone
        passed    = $overall
        checks    = @($checks)
    }
    $outParent = Split-Path -Parent $JsonOut
    if ($outParent -and -not (Test-Path -LiteralPath $outParent)) {
        New-Item -ItemType Directory -Path $outParent -Force | Out-Null
    }
    [IO.File]::WriteAllText($JsonOut, ($outObj | ConvertTo-Json -Depth 5) + "`n", [Text.Encoding]::UTF8)
}

if (-not $overall) { exit 1 }
exit 0
