# ReviewCommon.psm1 - review scripts common functions
# Users: review-security.ps1 / review-architecture.ps1 / review-backend.ps1 / review-all.ps1
# Rule: PowerShell 5.1 / UTF-8 BOM / exit 0/1/2
# Gate: Tier (who judges) != severity (exit code). Default FailOn=critical (重大 only). See ADR-007.

function New-ReviewResult {
    param(
        [string]$Tool = "review",
        [string]$RunId = ""
    )
    $meta = [pscustomobject]@{
        at = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        tool = $Tool
        inspection_status = "passed"
        inspection_notes = New-Object System.Collections.Generic.List[object]
    }
    if ($RunId) { $meta | Add-Member -NotePropertyName runId -NotePropertyValue $RunId }
    return [pscustomobject]@{
        tool = $Tool
        tier1 = New-Object System.Collections.Generic.List[object]
        tier2_candidates = New-Object System.Collections.Generic.List[object]
        meta = $meta
    }
}

function Add-InspectionSkip {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [Parameter(Mandatory)][string]$Reason,
        [string]$Id = "inspection-skip"
    )
    if ($null -eq $Result.meta.inspection_notes) {
        $Result.meta | Add-Member -NotePropertyName inspection_notes -NotePropertyValue (New-Object System.Collections.Generic.List[object]) -Force
    }
    [void]$Result.meta.inspection_notes.Add([pscustomobject]@{ kind = "skip"; id = $Id; reason = $Reason })
    if ($Result.meta.inspection_status -eq "passed") {
        $Result.meta.inspection_status = "skipped"
    }
}

function Add-InspectionError {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [Parameter(Mandatory)][string]$Reason,
        [string]$Id = "inspection-error"
    )
    if ($null -eq $Result.meta.inspection_notes) {
        $Result.meta | Add-Member -NotePropertyName inspection_notes -NotePropertyValue (New-Object System.Collections.Generic.List[object]) -Force
    }
    [void]$Result.meta.inspection_notes.Add([pscustomobject]@{ kind = "error"; id = $Id; reason = $Reason })
    $Result.meta.inspection_status = "failed"
}

function Add-Tier1Finding {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [Parameter(Mandatory)][string]$Id,
        [Parameter(Mandatory)][string]$Severity,
        [string]$File = "",
        [int]$Line = 0,
        [string]$Detail = ""
    )
    # Accept JP labels or English aliases (avoid ValidateSet encoding issues across WinPS/pwsh)
    # Hashtable keys are case-insensitive in PowerShell — do not duplicate critical/Critical
    $key = [string]$Severity
    $sev = $null
    if ($key -eq '重大' -or $key -eq 'critical') { $sev = '重大' }
    elseif ($key -eq '警告' -or $key -eq 'warning') { $sev = '警告' }
    elseif ($key -eq '提案' -or $key -eq 'proposal' -or $key -eq 'info') { $sev = '提案' }
    if (-not $sev) {
        Write-Error ("Add-Tier1Finding: invalid Severity '$Severity'")
        return
    }
    $finding = [pscustomobject]@{ id = $Id; severity = $sev; file = $File; line = $Line; detail = $Detail }
    [void]$Result.tier1.Add($finding)
}

function Add-Tier2Candidate {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [Parameter(Mandatory)][string]$Id,
        [string]$File = "",
        [int]$Line = 0,
        [string]$Note = ""
    )
    $candidate = [pscustomobject]@{ id = $Id; file = $File; line = $Line; note = $Note }
    [void]$Result.tier2_candidates.Add($candidate)
}

function Get-ExitCode {
    param(
        [psobject]$Result,
        [ValidateSet("critical","warning")][string]$FailOn = "critical"
    )
    if ($null -eq $Result) { return 2 }
    # Findings first: inspection_status=failed must not hide critical gate (review-all aggregate)
    $hasCritical = @($Result.tier1 | Where-Object { $_.severity -eq "重大" }).Count -gt 0
    if ($hasCritical) { return 1 }
    if ($FailOn -eq "warning") {
        $hasWarning = @($Result.tier1 | Where-Object { $_.severity -eq "警告" }).Count -gt 0
        if ($hasWarning) { return 1 }
    }
    if ($Result.meta -and $Result.meta.inspection_status -eq "failed") { return 2 }
    return 0
}

function Add-ReviewAllSyntheticFindings {
    param(
        [Parameter(Mandatory)][psobject]$Aggregate,
        [Parameter(Mandatory)][hashtable]$ExitCodes
    )
    if ($ExitCodes["scan-secrets"] -eq 1) {
        $Aggregate.tier1 += @([pscustomobject]@{ id="scan-secrets"; severity="重大"; file=""; line=0; detail="scan-secrets HIGH" })
    }
    if ($ExitCodes["verify"] -eq 1) {
        $Aggregate.tier1 += @([pscustomobject]@{ id="verify"; severity="重大"; file=""; line=0; detail="verify failed" })
    }
    if ($ExitCodes["invisible-chars"] -eq 1) {
        $Aggregate.tier1 += @([pscustomobject]@{ id="proofread-invisible-char"; severity="警告"; file=""; line=0; detail="invisible/zero-width chars detected (see check-proofread output; detect-only)" })
    }
}

function Get-ReviewAllExitCode {
    param(
        [Parameter(Mandatory)][psobject]$Aggregate,
        [Parameter(Mandatory)][hashtable]$ExitCodes,
        [ValidateSet("critical","warning")][string]$FailOn = "critical"
    )
    $gate = Get-ExitCode -Result $Aggregate -FailOn $FailOn
    $hasError = @($ExitCodes.Keys | Where-Object { $ExitCodes[$_] -eq 2 }).Count -gt 0
    if ($gate -eq 1) { return 1 }
    if ($hasError) { return 2 }
    return 0
}

function Save-ReviewJson {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [Parameter(Mandatory)][string]$Path,
        [ValidateSet("critical","warning")][string]$FailOn = "critical"
    )
    try {
        $dir = Split-Path -Parent $Path
        if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
        # NOTE: do not wrap Generic.List with @() — pwsh throws "Argument types do not match"
        $notes = New-Object System.Collections.ArrayList
        if ($null -ne $Result.meta -and $null -ne $Result.meta.inspection_notes) {
            $noteCount = $Result.meta.inspection_notes.Count
            for ($i = 0; $i -lt $noteCount; $i++) {
                $n = $Result.meta.inspection_notes[$i]
                if ($null -eq $n) { continue }
                [void]$notes.Add([pscustomobject]@{
                    kind = [string]$n.kind
                    id = [string]$n.id
                    reason = [string]$n.reason
                })
            }
        }
        $metaOut = New-Object PSObject
        $metaOut | Add-Member NoteProperty at ([string]$Result.meta.at)
        $metaOut | Add-Member NoteProperty tool ([string]$Result.meta.tool)
        $metaOut | Add-Member NoteProperty inspection_status ($(if ($Result.meta.inspection_status) { [string]$Result.meta.inspection_status } else { "passed" }))
        $metaOut | Add-Member NoteProperty inspection_notes @($notes.ToArray())
        if ($Result.meta.PSObject.Properties.Name -contains "runId" -and $Result.meta.runId) {
            $metaOut | Add-Member NoteProperty runId ([string]$Result.meta.runId)
        }
        $t1 = $Result.tier1.ToArray()
        $t2 = $Result.tier2_candidates.ToArray()
        $payload = New-Object PSObject
        $payload | Add-Member NoteProperty tool ([string]$Result.tool)
        $payload | Add-Member NoteProperty tier1 $t1
        $payload | Add-Member NoteProperty tier2_candidates $t2
        $payload | Add-Member NoteProperty exitCode ([int](Get-ExitCode -Result $Result -FailOn $FailOn))
        $payload | Add-Member NoteProperty meta $metaOut
        $json = ConvertTo-Json -InputObject $payload -Depth 6
        if ($null -eq $json) { throw "ConvertTo-Json returned null" }
        if ($json -is [System.Array]) { $json = [string]::Join("`n", [string[]]$json) }
        $enc = New-Object System.Text.UTF8Encoding $true
        [System.IO.File]::WriteAllText($Path, [string]$json, $enc)
        return $true
    } catch {
        Write-Host ("[WARN] JSON write failed: {0}" -f $_.Exception.Message) -ForegroundColor Yellow
        return $false
    }
}

function Write-ReviewSummary {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [ValidateSet("critical","warning")][string]$FailOn = "critical"
    )
    $critical = @($Result.tier1 | Where-Object { $_.severity -eq "重大" }).Count
    $warn = @($Result.tier1 | Where-Object { $_.severity -eq "警告" }).Count
    $proposal = @($Result.tier1 | Where-Object { $_.severity -eq "提案" }).Count
    $t2 = $Result.tier2_candidates.Count
    Write-Host ""
    Write-Host ("========== Review Summary ({0}) ==========" -f $Result.tool) -ForegroundColor Cyan
    Write-Host ("Tier1: 重大 {0} / 警告 {1} / 提案 {2}  |  Tier2: {3}" -f $critical, $warn, $proposal, $t2)
    if ($Result.meta -and $Result.meta.inspection_status -and $Result.meta.inspection_status -ne "passed") {
        Write-Host ("inspection_status: {0}" -f $Result.meta.inspection_status) -ForegroundColor Yellow
    }
    foreach ($f in $Result.tier1) {
        $prefix = "[{0}]" -f $f.severity
        $color = switch ($f.severity) { "重大" { "Red" } "警告" { "Yellow" } default { "Gray" } }
        $loc = if ($f.file) { "{0}:{1}" -f $f.file, $f.line } else { "" }
        Write-Host ("  {0} {1} {2} {3}" -f $prefix, $f.id, $loc, $f.detail) -ForegroundColor $color
    }
    foreach ($c in $Result.tier2_candidates) {
        $loc = if ($c.file) { "{0}:{1}" -f $c.file, $c.line } else { "" }
        Write-Host ("  [candidate] {0} {1} {2}" -f $c.id, $loc, $c.note) -ForegroundColor DarkYellow
    }
    if ($Result.meta -and $Result.meta.inspection_status -eq "failed") {
        Write-Host ""; Write-Host "[ERR] Inspection failed (could not complete checks)" -ForegroundColor Yellow
    } elseif ($critical -gt 0) {
        Write-Host ""; Write-Host "[NG] Critical findings exist" -ForegroundColor Red
    } elseif ($FailOn -eq "warning" -and $warn -gt 0) {
        Write-Host ""; Write-Host "[NG] Warning findings exist (FailOn=warning)" -ForegroundColor Red
    } elseif ($warn -gt 0) {
        Write-Host ""; Write-Host "[WARN] Warnings exist" -ForegroundColor Yellow
    } else {
        Write-Host ""; Write-Host "[OK] No critical/warning Tier1" -ForegroundColor Green
    }
}

Export-ModuleMember -Function New-ReviewResult, Add-InspectionSkip, Add-InspectionError, Add-Tier1Finding, Add-Tier2Candidate, Get-ExitCode, Add-ReviewAllSyntheticFindings, Get-ReviewAllExitCode, Save-ReviewJson, Write-ReviewSummary
