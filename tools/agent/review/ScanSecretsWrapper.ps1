# ScanSecretsWrapper.ps1 - scan-secrets.ps1 invocation wrapper for review-security
# Rule: PowerShell 5.1 / UTF-8 BOM

function Invoke-ScanSecretsCheck {
    param([string]$ProjectDir, [psobject]$Result)
    $harnessRoot = Split-Path -Parent $PSScriptRoot
    if (-not $harnessRoot) { $harnessRoot = "library\harness" }
    try {
        $scanCandidates2 = @(
            (Join-Path $harnessRoot "scan-secrets.ps1"),
            (Join-Path (Join-Path $harnessRoot "scripts") "scan-secrets.ps1"),
            "library\harness\scan-secrets.ps1",
            "tools\agent\scan-secrets.ps1"
        )
        $scanPath = $null; foreach ($c in $scanCandidates2) { if (Test-Path -LiteralPath $c) { $scanPath = $c; break } }
        if (-not $scanPath) { $scanPath = $scanCandidates2[0] }
        if (Test-Path -LiteralPath $scanPath) {
            $out = $pwsh = if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { Get-PwshExecutable } else { if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" } }
            $out = & $pwsh -NoProfile -ExecutionPolicy Bypass -File $scanPath -ProjectDir $ProjectDir 2>&1
            $code = $LASTEXITCODE
            $outStr = @($out | ForEach-Object { "$_" }) -join [Environment]::NewLine
            if ($code -eq 1) {
                $lines = $outStr -split "`r?`n" | Where-Object { $_ -match "\[HIGH\]" }
                if ($lines.Count -eq 0) { $lines = @("scan-secrets HIGH detected") }
                foreach ($l in $lines) {
                    $file = ""; $lineNum = 0
                    if ($l -match "([^\s:]+):(\d+)\s*:") { $file = $Matches[1]; $lineNum = [int]$Matches[2] }
                    Add-Tier1Finding -Result $Result -Id "A02-secret" -Severity "重大" -File $file -Line $lineNum -Detail ($l.Trim())
                }
            } elseif ($code -eq 2) {
                if (Get-Command Add-InspectionError -ErrorAction SilentlyContinue) { Add-InspectionError -Result $Result -Reason "scan-secrets returned exit code 2 (execution error)" -Id "A02-secret-err" }; Write-Host "[WARN] scan-secrets execution error" -ForegroundColor Yellow
            } else {
                Write-Host "[OK] scan-secrets: no HIGH" -ForegroundColor Green
            }
        } else {
            Write-Host "[SKIP] scan-secrets.ps1 not found" -ForegroundColor Yellow
        }
    } catch {
        Write-Host "[WARN] scan-secrets invocation failed: $($_.Exception.Message)" -ForegroundColor Yellow
    }
}
