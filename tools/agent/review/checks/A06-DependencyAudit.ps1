# A06-DependencyAudit.ps1 - dependency vulnerability audits (A06)
# Rule: PowerShell 5.1 / UTF-8 BOM
#
# Severity policy (gate-relevant):
#   - npm / pip-audit / govulncheck: High/Critical only -> Tier1 重大
#   - moderate / low / unknown without high vulns: ignored (not a finding)
#   - dotnet list package --vulnerable: any reported vuln -> Tier1 警告 (severity often unstable)
# Default when a vuln entry has no severity field: treat as "high" (conservative).
# AuditTimeoutSec: per-tool wall-clock timeout (default 120s). Hang must not stall the loop.

function Invoke-A06TimedCommand {
    param(
        [Parameter(Mandatory)][string]$FileName,
        [string[]]$ArgumentList = @(),
        [int]$TimeoutSec = 120
    )
    $result = [pscustomobject]@{ TimedOut = $false; ExitCode = -1; Output = ""; Error = "" }
    $resolved = $FileName
    $cmd = Get-Command $FileName -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) { $resolved = $cmd.Source }
    $tmp = [IO.Path]::GetTempFileName()
    $stdoutPath = "$tmp.out"
    $stderrPath = "$tmp.err"
    try {
        $startParams = @{
            FilePath               = $resolved
            WorkingDirectory       = (Get-Location).ProviderPath
            RedirectStandardOutput = $stdoutPath
            RedirectStandardError  = $stderrPath
            NoNewWindow            = $true
            PassThru               = $true
        }
        if ($ArgumentList -and $ArgumentList.Count -gt 0) {
            # PS5.1 Start-Process wants a single string for ArgumentList when quoting matters
            $argLine = ($ArgumentList | ForEach-Object {
                $a = "$_"
                if ($a -match '\s') { '"' + ($a -replace '"','\"') + '"' } else { $a }
            }) -join ' '
            $startParams['ArgumentList'] = $argLine
        }
        $p = Start-Process @startParams
        # PS5.1: must touch .Handle or ExitCode stays empty and [int]$null -> 0
        $null = $p.Handle
        if ($TimeoutSec -le 0) {
            $p.WaitForExit()
        } else {
            $ok = $p.WaitForExit($TimeoutSec * 1000)
            if (-not $ok) {
                $result.TimedOut = $true
                try { $p.Kill() } catch {}
                try { [void]$p.WaitForExit(5000) } catch {}
            }
        }
        if ($p.HasExited -and -not $result.TimedOut) {
            if ($null -eq $p.ExitCode) { $result.ExitCode = -1 }
            else { $result.ExitCode = [int]$p.ExitCode }
        }
        $chunks = New-Object System.Collections.Generic.List[string]
        foreach ($f in @($stdoutPath, $stderrPath)) {
            if (Test-Path -LiteralPath $f) {
                try { $chunks.Add([IO.File]::ReadAllText($f)) } catch {}
            }
        }
        $result.Output = ($chunks -join "`n")
    } catch {
        $result.Error = $_.Exception.Message
        $result.ExitCode = -1
    } finally {
        foreach ($f in @($stdoutPath, $stderrPath, $tmp)) {
            if (Test-Path -LiteralPath $f) { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
        }
    }
    return $result
}

function Add-A06InspectionNote {
    param([psobject]$Result, [string]$Note)
    if ($null -eq $Result.meta) { return }
    if ($null -eq $Result.meta.inspection_notes) {
        $Result.meta | Add-Member -NotePropertyName inspection_notes -NotePropertyValue (New-Object System.Collections.Generic.List[object]) -Force
    }
    # Do not reassign List[object] with Object[] — PS 5.1 throws "Argument types do not match"
    $notes = $Result.meta.inspection_notes
    if ($notes -is [System.Collections.IList] -and -not ($notes -is [string]) -and $notes.GetType().Name -ne 'Object[]') {
        try { [void]$notes.Add($Note) } catch { [void]$notes.Add([pscustomobject]@{ note = $Note }) }
    } else {
        $Result.meta.inspection_notes = @($notes) + @($Note)
    }
    # Surface in Tier1 so JSON consumers see it (severity 警告: does not fail default gate; Task 024 may promote)
    Add-Tier1Finding -Result $Result -Id "A06-inspection" -Severity "警告" -File "" -Line 0 -Detail $Note
}

function Invoke-A06DependencyAuditCheck {
    param(
        [psobject]$Result,
        [switch]$Fast,
        [int]$AuditTimeoutSec = 120
    )
    if ($Fast) {
        Write-Host "[SKIP] dependency audits (A06) skipped in -Fast mode" -ForegroundColor Yellow
        return
    }

    # --- Node npm audit ---
    if (Test-Path -LiteralPath "package.json") {
        if (Test-CommandExists "npm") {
            $r = Invoke-A06TimedCommand -FileName "npm" -ArgumentList @("audit","--json") -TimeoutSec $AuditTimeoutSec
            if ($r.TimedOut) {
                Add-A06InspectionNote -Result $Result -Note ("npm audit TIMEOUT after {0}s" -f $AuditTimeoutSec)
                Write-Host ("[WARN] npm audit timed out ({0}s)" -f $AuditTimeoutSec) -ForegroundColor Yellow
            } elseif ($r.Error) {
                Add-A06InspectionNote -Result $Result -Note ("npm audit failed to start: {0}" -f $r.Error)
                Write-Host ("[WARN] npm audit failed: {0}" -f $r.Error) -ForegroundColor Yellow
            } else {
                $audit = $null
                try { $audit = $r.Output | ConvertFrom-Json -ErrorAction Stop } catch {}
                if (-not $audit) {
                    Add-A06InspectionNote -Result $Result -Note ("npm audit JSON parse failed (exit={0})" -f $r.ExitCode)
                    Write-Host "[WARN] npm audit JSON parse failed" -ForegroundColor Yellow
                } else {
                    $found = $false
                    if ($audit.vulnerabilities) {
                        foreach ($k in $audit.vulnerabilities.PSObject.Properties) {
                            $v = $k.Value
                            $sev = "$($v.severity)".ToLower()
                            if ($sev -in @("high","critical")) {
                                $detail = "$($k.Name) $($v.severity) via $($v.via -join ',')"
                                Add-Tier1Finding -Result $Result -Id "A06-npm-audit" -Severity "重大" -File "package.json" -Line 0 -Detail $detail
                                $found = $true
                            }
                        }
                    } elseif ($audit.advisories) {
                        foreach ($k in $audit.advisories.PSObject.Properties) {
                            $v = $k.Value
                            if ("$($v.severity)".ToLower() -in @("high","critical")) {
                                Add-Tier1Finding -Result $Result -Id "A06-npm-audit" -Severity "重大" -File "package.json" -Line 0 -Detail "$($v.module_name) $($v.severity)"
                                $found = $true
                            }
                        }
                    }
                    if ($found) { Write-Host "[NG] npm audit High/Critical found" -ForegroundColor Red }
                    else { Write-Host "[OK] npm audit no High/Critical" -ForegroundColor Green }
                }
            }
        } else {
            Add-A06InspectionNote -Result $Result -Note "npm not found (package.json present; A06 npm audit not run)"
            Write-Host "[WARN] npm not found (audit not run)" -ForegroundColor Yellow
        }
    }

    # --- Python pip-audit ---
    if ((Test-Path -LiteralPath "requirements.txt") -or (Test-Path -LiteralPath "pyproject.toml") -or (Test-Path -LiteralPath "setup.py")) {
        if (Test-CommandExists "pip-audit") {
            $r = Invoke-A06TimedCommand -FileName "pip-audit" -ArgumentList @("-f","json") -TimeoutSec $AuditTimeoutSec
            if ($r.TimedOut) {
                Add-A06InspectionNote -Result $Result -Note ("pip-audit TIMEOUT after {0}s" -f $AuditTimeoutSec)
                Write-Host ("[WARN] pip-audit timed out ({0}s)" -f $AuditTimeoutSec) -ForegroundColor Yellow
            } elseif ($r.Error) {
                Add-A06InspectionNote -Result $Result -Note ("pip-audit failed to start: {0}" -f $r.Error)
                Write-Host ("[WARN] pip-audit failed: {0}" -f $r.Error) -ForegroundColor Yellow
            } elseif (-not $r.Output.Trim()) {
                # exit 0 + empty often means no vulns
                if ($r.ExitCode -eq 0) { Write-Host "[OK] pip-audit no High/Critical" -ForegroundColor Green }
                else {
                    Add-A06InspectionNote -Result $Result -Note ("pip-audit empty output (exit={0})" -f $r.ExitCode)
                    Write-Host "[WARN] pip-audit empty output" -ForegroundColor Yellow
                }
            } else {
                $pipData = $null
                try { $pipData = $r.Output | ConvertFrom-Json -ErrorAction Stop } catch {}
                if (-not $pipData) {
                    Add-A06InspectionNote -Result $Result -Note ("pip-audit JSON parse failed (exit={0})" -f $r.ExitCode)
                    Write-Host "[WARN] pip-audit JSON parse failed" -ForegroundColor Yellow
                } else {
                    $entries = @()
                    if ($pipData -is [Array]) { $entries = $pipData }
                    elseif ($pipData.vulnerabilities) { $entries = @($pipData.vulnerabilities) }
                    elseif ($pipData.dependencies) { $entries = @($pipData.dependencies) }
                    $found = $false
                    foreach ($e in $entries) {
                        $name = $e.name; if (-not $name) { $name = $e.package }
                        # Prefer nested vulns[]; package-level severity if present
                        $vulns = $e.vulns; if (-not $vulns) { $vulns = $e.vulnerabilities }
                        if ($vulns) {
                            foreach ($v in @($vulns)) {
                                $sev = "$($v.severity)".ToLower()
                                if (-not $sev) { $sev = "high" }
                                if ($sev -in @("high","critical")) {
                                    $vid = $v.id; if (-not $vid) { $vid = ($v.aliases -join ',') }
                                    Add-Tier1Finding -Result $Result -Id "A06-pip-audit" -Severity "重大" -File "requirements.txt" -Line 0 -Detail "$name $vid ($sev)"
                                    $found = $true
                                }
                            }
                        } else {
                            # Flat entry with severity (no -or $name: name alone must not force 重大)
                            $sev = "$($e.severity)".ToLower()
                            if ($sev -in @("high","critical")) {
                                $vid = $e.id; if (-not $vid) { $vid = $e.advisory }
                                Add-Tier1Finding -Result $Result -Id "A06-pip-audit" -Severity "重大" -File "requirements.txt" -Line 0 -Detail "$name $vid ($sev)"
                                $found = $true
                            }
                        }
                    }
                    if ($found) { Write-Host "[NG] pip-audit High/Critical found" -ForegroundColor Red }
                    else { Write-Host "[OK] pip-audit no High/Critical" -ForegroundColor Green }
                }
            }
        } else {
            Add-A06InspectionNote -Result $Result -Note "pip-audit not found (Python project present; A06 pip-audit not run)"
            Write-Host "[WARN] pip-audit not found (audit not run)" -ForegroundColor Yellow
        }
    }

    # --- Go govulncheck ---
    if (Test-Path -LiteralPath "go.mod") {
        if (Test-CommandExists "govulncheck") {
            $r = Invoke-A06TimedCommand -FileName "govulncheck" -ArgumentList @("./...","-json") -TimeoutSec $AuditTimeoutSec
            if ($r.TimedOut) {
                Add-A06InspectionNote -Result $Result -Note ("govulncheck TIMEOUT after {0}s" -f $AuditTimeoutSec)
                Write-Host ("[WARN] govulncheck timed out ({0}s)" -f $AuditTimeoutSec) -ForegroundColor Yellow
            } elseif ($r.Error) {
                Add-A06InspectionNote -Result $Result -Note ("govulncheck failed to start: {0}" -f $r.Error)
                Write-Host ("[WARN] govulncheck failed: {0}" -f $r.Error) -ForegroundColor Yellow
            } elseif ($r.ExitCode -ne 0 -and -not $r.Output.Trim()) {
                Add-A06InspectionNote -Result $Result -Note ("govulncheck exit={0} with empty output" -f $r.ExitCode)
                Write-Host "[WARN] govulncheck failed (non-zero, no output)" -ForegroundColor Yellow
            } else {
                $found = $false
                foreach ($line in ($r.Output -split "`r?`n")) {
                    if ($line -match '"finding"' -or ($line -match '"osv"' -and $line -match '"id"')) {
                        $trim = $line.Trim()
                        Add-Tier1Finding -Result $Result -Id "A06-govulncheck" -Severity "重大" -File "go.mod" -Line 0 -Detail $trim.Substring(0, [Math]::Min(200, $trim.Length))
                        $found = $true
                    }
                }
                if ($found) { Write-Host "[NG] govulncheck findings" -ForegroundColor Red }
                else { Write-Host "[OK] govulncheck no vuln" -ForegroundColor Green }
            }
        } else {
            Add-A06InspectionNote -Result $Result -Note "govulncheck not found (go.mod present; A06 not run)"
            Write-Host "[WARN] govulncheck not found (audit not run)" -ForegroundColor Yellow
        }
    }

    # --- .NET (no depth cap: find all csproj/sln under repo, still skip node_modules etc. via -Recurse default) ---
    $dotnetRoots = @()
    try {
        $dotnetRoots = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
            ($_.Extension -eq '.csproj' -or $_.Extension -eq '.sln') -and
            ($_.FullName -notmatch '[\\/](\.git|node_modules|\.venv[^\\/]*|venv|bin|obj|\.vs)([\\/]|$)')
        } | Select-Object -First 50)
    } catch { $dotnetRoots = @() }
    if ($dotnetRoots.Count -gt 0) {
        if (Test-CommandExists "dotnet") {
            $r = Invoke-A06TimedCommand -FileName "dotnet" -ArgumentList @("list","package","--vulnerable","--include-transitive") -TimeoutSec $AuditTimeoutSec
            if ($r.TimedOut) {
                Add-A06InspectionNote -Result $Result -Note ("dotnet list package TIMEOUT after {0}s" -f $AuditTimeoutSec)
                Write-Host ("[WARN] dotnet list package timed out ({0}s)" -f $AuditTimeoutSec) -ForegroundColor Yellow
            } elseif ($r.Error) {
                Add-A06InspectionNote -Result $Result -Note ("dotnet list package failed to start: {0}" -f $r.Error)
                Write-Host ("[WARN] dotnet list package failed: {0}" -f $r.Error) -ForegroundColor Yellow
            } else {
                $dotnetOut = $r.Output
                $dotnetLines = $dotnetOut -split "`r?`n"
                $headerIdx = -1
                for ($di = 0; $di -lt $dotnetLines.Count; $di++) {
                    if ($dotnetLines[$di] -match "has the following vulnerable packages") { $headerIdx = $di; break }
                }
                $vulnLines = @()
                if ($headerIdx -ge 0) {
                    for ($di = $headerIdx + 1; $di -lt $dotnetLines.Count; $di++) {
                        if ($dotnetLines[$di] -match "^\s*>\s+\S+") { $vulnLines += $dotnetLines[$di].Trim() }
                    }
                } else {
                    $vulnLines = @($dotnetLines | Where-Object { $_ -match "^\s*>\s+\S+" })
                }
                $primary = "*.csproj"
                try {
                    $first = $dotnetRoots | Select-Object -First 1
                    $rootLen2 = (Get-Location).Path.Length + 1
                    if ($first -and $first.FullName.Length -gt $rootLen2) { $primary = $first.FullName.Substring($rootLen2) }
                } catch {}
                if ($vulnLines.Count -gt 0) {
                    foreach ($vl in $vulnLines) {
                        Add-Tier1Finding -Result $Result -Id "A06-dotnet-vuln" -Severity "警告" -File $primary -Line 0 -Detail $vl
                    }
                    Write-Host ("[WARN] dotnet vulnerable packages found: {0}" -f $vulnLines.Count) -ForegroundColor Yellow
                } elseif ($dotnetOut -match "has the following vulnerable packages") {
                    Add-Tier1Finding -Result $Result -Id "A06-dotnet-vuln" -Severity "警告" -File $primary -Line 0 -Detail "dotnet reported vulnerable packages (raw output unparsed)"
                    Write-Host "[WARN] dotnet reported vulnerable packages (unparsed)" -ForegroundColor Yellow
                } elseif ($dotnetOut -match "(?i)no vulnerable packages" -or $r.ExitCode -eq 0) {
                    Write-Host "[OK] dotnet no vulnerable packages" -ForegroundColor Green
                } else {
                    # Do NOT claim OK on unexpected output
                    Add-A06InspectionNote -Result $Result -Note ("dotnet list package unexpected output (exit={0})" -f $r.ExitCode)
                    Write-Host "[WARN] dotnet list package unexpected output (not treated as clean)" -ForegroundColor Yellow
                }
            }
        } else {
            Add-A06InspectionNote -Result $Result -Note "dotnet not found (.csproj/.sln present; A06 not run)"
            Write-Host "[WARN] dotnet not found (audit not run)" -ForegroundColor Yellow
        }
    }
}

# ---------------------------------------------------------------------------
# License audit / SBOM generation (C2: docs/spec/security-sbom-licenses.md)
#   - Network-zero: only local scanners / lockfiles are used (never npx without --no-install)
#   - High-risk license (GPL/AGPL/SSPL/CC-BY-NC...) -> Tier1 警告 (ADR-007: gate only with -FailOn warning)
#   - Unknown / custom license -> Tier2 candidate (never gates)
#   - No scanner available -> Add-InspectionSkip (no Tier1 finding, so -FailOn warning stays green)
#   - SBOM output is opt-in (-GenerateSbom / -SbomOut) to avoid creating untracked files
# LicensePolicyPath (optional JSON): { "allowPackages": ["name", ...], "denyLicenses": ["regex", ...] }
# ---------------------------------------------------------------------------

$script:A06PermissiveRegex = '^(MIT|MIT-0|APACHE-2\.0|APACHE-1\.1|BSD-2-CLAUSE|BSD-3-CLAUSE|BSD|ISC|0BSD|CC0-1\.0|UNLICENSE|PYTHON-2\.0|PSF-2\.0|ZLIB|WTFPL|BLUEOAK-1\.0\.0|CC-BY-3\.0|CC-BY-4\.0)$'
$script:A06WeakCopyleftRegex = '^(LGPL|MPL|EPL|CDDL)'
# (?<!L) keeps LGPL out; EUPL / SSPL / Commons Clause / CC-BY-NC are treated as high risk (spec 3.2)
$script:A06StrongCopyleftRegex = '(?<![A-Z0-9])(?<!L)A?GPL(-[0-9]+(\.[0-9]+)?)?(\+)?(?![A-Z0-9])|EUPL|SSPL|COMMONS-CLAUSE|CC-BY-NC'

function Get-A06LicenseClass {
    # Classify a single (non-compound) SPDX license id: permissive | weak | strong | unknown
    param([string]$License)
    $l = "$License".Trim().Trim('(', ')').Trim().ToUpperInvariant()
    if (-not $l -or $l -eq 'UNKNOWN' -or $l -eq 'NOASSERTION' -or $l -eq 'NONE' -or $l -eq 'UNLICENSED' -or $l -match '^SEE LICENSE') { return 'unknown' }
    # "GPL-2.0 WITH Classpath-exception-2.0" etc.: the exception relaxes the copyleft -> treat as weak
    if ($l -match '\sWITH\s') { return 'weak' }
    if ($l -match $script:A06PermissiveRegex) { return 'permissive' }
    if ($l -match $script:A06StrongCopyleftRegex) { return 'strong' }
    if ($l -match $script:A06WeakCopyleftRegex) { return 'weak' }
    return 'unknown'
}

function Split-A06SpdxTopLevel {
    # Split an SPDX expression on a top-level operator (' OR ' / ' AND '), ignoring operators inside parentheses
    param([string]$Expression, [string]$Operator)
    $parts = New-Object System.Collections.Generic.List[string]
    $depth = 0
    $start = 0
    $delim = " $Operator "
    for ($i = 0; $i -lt $Expression.Length; $i++) {
        $ch = $Expression[$i]
        if ($ch -eq '(') { $depth++ }
        elseif ($ch -eq ')') { $depth-- }
        elseif ($depth -eq 0 -and $i + $delim.Length -le $Expression.Length -and $Expression.Substring($i, $delim.Length) -eq $delim) {
            [void]$parts.Add($Expression.Substring($start, $i - $start))
            $start = $i + $delim.Length
            $i = $start - 1
        }
    }
    [void]$parts.Add($Expression.Substring($start))
    return $parts.ToArray()
}

function Test-SpdxExpressionCompliant {
    # $true  = compliant (permissive / weak copyleft / unknown-needs-review)
    # $false = high-risk (strong copyleft or non-commercial) with no compliant alternative
    # OR: any compliant alternative is enough. AND: every term must be compliant. AND binds tighter than OR.
    param([string]$Expression, [string[]]$ExtraDenyPatterns = @())
    $e = "$Expression".Trim()
    if (-not $e) { return $true }
    $e = ($e -replace '\s+', ' ').ToUpperInvariant()
    # strip redundant outer parentheses
    while ($e.StartsWith('(') -and $e.EndsWith(')')) {
        $depth = 0; $wraps = $true
        for ($i = 0; $i -lt $e.Length - 1; $i++) {
            if ($e[$i] -eq '(') { $depth++ } elseif ($e[$i] -eq ')') { $depth-- }
            if ($depth -eq 0) { $wraps = $false; break }
        }
        if (-not $wraps) { break }
        $e = $e.Substring(1, $e.Length - 2).Trim()
    }
    $orParts = @(Split-A06SpdxTopLevel -Expression $e -Operator 'OR')
    if ($orParts.Count -gt 1) {
        foreach ($p in $orParts) { if (Test-SpdxExpressionCompliant -Expression $p -ExtraDenyPatterns $ExtraDenyPatterns) { return $true } }
        return $false
    }
    $andParts = @(Split-A06SpdxTopLevel -Expression $e -Operator 'AND')
    if ($andParts.Count -gt 1) {
        foreach ($p in $andParts) { if (-not (Test-SpdxExpressionCompliant -Expression $p -ExtraDenyPatterns $ExtraDenyPatterns)) { return $false } }
        return $true
    }
    foreach ($d in $ExtraDenyPatterns) { if ($d -and $e -match $d.ToUpperInvariant()) { return $false } }
    return ((Get-A06LicenseClass -License $e) -ne 'strong')
}

function Set-A06MetaValue {
    param([psobject]$Result, [string]$Name, $Value)
    if ($null -eq $Result -or $null -eq $Result.meta) { return }
    $Result.meta | Add-Member -NotePropertyName $Name -NotePropertyValue $Value -Force
}

function Get-A06ComponentFile {
    param([string]$Type)
    switch -Regex ("$Type".ToLowerInvariant()) {
        '^(npm|node)' { if (Test-Path -LiteralPath "package.json") { return "package.json" } }
        '^(python|pypi|pip)' { foreach ($f in @("requirements.txt","pyproject.toml","setup.py")) { if (Test-Path -LiteralPath $f) { return $f } } }
        '^go' { if (Test-Path -LiteralPath "go.mod") { return "go.mod" } }
        '^(rust|cargo)' { if (Test-Path -LiteralPath "Cargo.toml") { return "Cargo.toml" } }
    }
    return ""
}

function Invoke-A06LicenseAuditCheck {
    param(
        [psobject]$Result,
        [switch]$Fast,
        [int]$AuditTimeoutSec = 120,
        [string]$LicensePolicyPath = ""
    )
    if ($Fast) {
        Write-Host "[SKIP] license audit skipped in -Fast mode" -ForegroundColor Yellow
        return
    }

    $allowPackages = @()
    $denyPatterns = @()
    if ($LicensePolicyPath) {
        if (Test-Path -LiteralPath $LicensePolicyPath) {
            try {
                $policy = Get-Content -LiteralPath $LicensePolicyPath -Raw -Encoding UTF8 | ConvertFrom-Json -ErrorAction Stop
                if ($policy.allowPackages) { $allowPackages = @($policy.allowPackages) }
                if ($policy.denyLicenses) { $denyPatterns = @($policy.denyLicenses) }
            } catch {
                Add-InspectionSkip -Result $Result -Id "A06-license-policy" -Reason ("License policy parse failed: {0}" -f $LicensePolicyPath)
                Write-Host "[WARN] license policy JSON parse failed (default policy used)" -ForegroundColor Yellow
            }
        } else {
            Add-InspectionSkip -Result $Result -Id "A06-license-policy" -Reason ("License policy not found: {0}" -f $LicensePolicyPath)
            Write-Host "[WARN] license policy file not found (default policy used)" -ForegroundColor Yellow
        }
    }

    $components = New-Object System.Collections.Generic.List[object]
    $scanner = ""

    # 1) Syft-first (all ecosystems at once)
    if (Test-CommandExists "syft") {
        $r = Invoke-A06TimedCommand -FileName "syft" -ArgumentList @("scan", "dir:.", "-o", "json") -TimeoutSec $AuditTimeoutSec
        if (-not $r.TimedOut -and -not $r.Error -and $r.Output) {
            try {
                $syftObj = $r.Output | ConvertFrom-Json -ErrorAction Stop
                foreach ($art in @($syftObj.artifacts)) {
                    $licNames = @($art.licenses | ForEach-Object { if ($_.spdxExpression) { $_.spdxExpression } else { $_.value } } | Where-Object { $_ })
                    $licStr = $licNames -join ' OR '
                    if (-not $licStr) { $licStr = "UNKNOWN" }
                    [void]$components.Add([pscustomobject]@{ Name = $art.name; Version = $art.version; Type = $art.type; License = $licStr })
                }
                if ($components.Count -gt 0) { $scanner = "syft" }
            } catch {
                # unparsable syft output: fall through to the local fallbacks
                $components.Clear()
            }
        }
    }

    # 1.5) Syft が UNKNOWN の npm パッケージについて、package-lock.json があれば license を補完
    if (Test-Path -LiteralPath "package-lock.json") {
        $unknownNpm = @($components | Where-Object { $_.Type -in @("npm", "nodejs") -and $_.License -eq "UNKNOWN" })
        if ($unknownNpm.Count -gt 0 -or $components.Count -eq 0) {
            try {
                $lockRaw = (Get-Content -LiteralPath "package-lock.json" -Raw -Encoding UTF8) -replace '(?<=[{,])(\s*)""(\s*):', '$1"__root__"$2:'
                $lock = $lockRaw | ConvertFrom-Json -ErrorAction Stop
                if ($lock.packages) {
                    $lockLicMap = @{}
                    foreach ($prop in $lock.packages.PSObject.Properties) {
                        if (-not $prop.Name -or $prop.Name -eq "__root__") { continue }
                        $lic = $prop.Value.license
                        if ($lic -is [array]) { $lic = $lic -join ' OR ' }
                        if ($lic) {
                            $pkgName = $prop.Name -replace '^.*node_modules/', ''
                            $lockLicMap[$pkgName] = "$lic"
                        }
                    }
                    if ($components.Count -eq 0) {
                        foreach ($k in $lockLicMap.Keys) {
                            [void]$components.Add([pscustomobject]@{ Name = $k; Version = ""; Type = "npm"; License = $lockLicMap[$k] })
                        }
                        if ($components.Count -gt 0) { $scanner = "package-lock.json" }
                    } else {
                        foreach ($c in $components) {
                            if ($c.License -eq "UNKNOWN" -and $lockLicMap.ContainsKey($c.Name)) {
                                $c.License = $lockLicMap[$c.Name]
                            }
                        }
                    }
                }
            } catch {}
        }
    }

    # 2) Node fallback: license-checker (local only) or package-lock.json parse (zero dependency)
    if ($components.Count -eq 0 -and (Test-Path -LiteralPath "package.json")) {
        $checkerBin = ""
        foreach ($cand in @("node_modules/.bin/license-checker.cmd", "node_modules/.bin/license-checker")) {
            if (Test-Path -LiteralPath $cand) { $checkerBin = (Resolve-Path -LiteralPath $cand).ProviderPath; break }
        }
        if (-not $checkerBin -and (Test-CommandExists "license-checker")) { $checkerBin = "license-checker" }
        if ($checkerBin) {
            $r = Invoke-A06TimedCommand -FileName $checkerBin -ArgumentList @("--json") -TimeoutSec $AuditTimeoutSec
            if (-not $r.TimedOut -and -not $r.Error -and $r.Output) {
                try {
                    $json = $r.Output | ConvertFrom-Json -ErrorAction Stop
                    foreach ($p in $json.PSObject.Properties) {
                        [void]$components.Add([pscustomobject]@{ Name = $p.Name; Version = $p.Value.version; Type = "npm"; License = "$($p.Value.licenses)" })
                    }
                    if ($components.Count -gt 0) { $scanner = "license-checker" }
                } catch { $components.Clear() }
            }
        }
        if ($components.Count -eq 0 -and (Test-Path -LiteralPath "package-lock.json")) {
            try {
                # PS 5.1 ConvertFrom-Json rejects the empty root key ("") that every package-lock has: rename it first
                $lockRaw = (Get-Content -LiteralPath "package-lock.json" -Raw -Encoding UTF8) -replace '(?<=[{,])(\s*)""(\s*):', '$1"__root__"$2:'
                $lock = $lockRaw | ConvertFrom-Json -ErrorAction Stop
                if ($lock.packages) {
                    foreach ($prop in $lock.packages.PSObject.Properties) {
                        if (-not $prop.Name -or $prop.Name -eq "__root__") { continue }  # root project entry
                        $lic = $prop.Value.license
                        if ($lic -is [array]) { $lic = $lic -join ' OR ' }
                        if ($lic) {
                            $pkgName = $prop.Name -replace '^.*node_modules/', ''
                            [void]$components.Add([pscustomobject]@{ Name = $pkgName; Version = $prop.Value.version; Type = "npm"; License = "$lic" })
                        }
                    }
                }
                if ($components.Count -gt 0) { $scanner = "package-lock.json" }
            } catch { $components.Clear() }
        }
    }

    # 3) Nothing scannable: skip safely (no Tier1 finding -> -FailOn warning is not affected)
    if ($components.Count -eq 0) {
        Add-InspectionSkip -Result $Result -Id "A06-license-audit" -Reason "No license scanner or lockfile metadata available (syft / license-checker / package-lock.json not found)"
        Set-A06MetaValue -Result $Result -Name "license_audit" -Value ([pscustomobject]@{ status = "skipped"; scanner = ""; packages = 0; high_risk = 0; unknown = 0 })
        Write-Host "[SKIP] license audit: no scanner or lockfile metadata available" -ForegroundColor Yellow
        return
    }

    # 4) Evaluate
    $riskCount = 0
    $unknownCount = 0
    foreach ($c in $components) {
        if ($allowPackages -contains $c.Name) { continue }
        $file = Get-A06ComponentFile -Type $c.Type
        if (-not (Test-SpdxExpressionCompliant -Expression $c.License -ExtraDenyPatterns $denyPatterns)) {
            $riskCount++
            $msg = ("High-risk copyleft/non-commercial license: {0}@{1} ({2})" -f $c.Name, $c.Version, $c.License)
            Add-Tier1Finding -Result $Result -Id "A06-license-risk" -Severity "警告" -File $file -Line 0 -Detail $msg
        } elseif ((Get-A06LicenseClass -License $c.License) -eq 'unknown' -and ("$($c.License)" -notmatch '(?i)\s(OR|AND)\s')) {
            $unknownCount++
            Add-Tier2Candidate -Result $Result -Id "A06-license-unknown" -File $file -Line 0 -Note ("Unknown/custom license needs review: {0}@{1} ({2})" -f $c.Name, $c.Version, $c.License)
        }
    }

    Set-A06MetaValue -Result $Result -Name "license_audit" -Value ([pscustomobject]@{ status = "scanned"; scanner = $scanner; packages = $components.Count; high_risk = $riskCount; unknown = $unknownCount })
    if ($riskCount -gt 0) {
        Write-Host ("[NG] license audit ({0}): {1} high-risk license(s) detected" -f $scanner, $riskCount) -ForegroundColor Red
    } else {
        Write-Host ("[OK] license audit ({0}): {1} package(s) scanned, no high-risk license" -f $scanner, $components.Count) -ForegroundColor Green
    }
    if ($unknownCount -gt 0) {
        Write-Host ("[info] license audit: {0} package(s) with unknown/custom license (Tier2 candidate)" -f $unknownCount) -ForegroundColor Cyan
    }
}

function Invoke-A06SbomGenerateCheck {
    param(
        [psobject]$Result,
        [switch]$Fast,
        [switch]$GenerateSbom,
        [string]$SbomOut = "",
        [int]$AuditTimeoutSec = 120
    )
    # Opt-in only: never create untracked files during a normal review
    if (-not $GenerateSbom -and -not $SbomOut) { return }
    if ($Fast) {
        Write-Host "[SKIP] SBOM generation skipped in -Fast mode" -ForegroundColor Yellow
        return
    }

    $targetPath = $SbomOut
    if (-not $targetPath) { $targetPath = Join-Path (Join-Path (Get-Location).ProviderPath "docs") ".sbom.json" }
    elseif (-not [IO.Path]::IsPathRooted($targetPath)) { $targetPath = Join-Path (Get-Location).ProviderPath $targetPath }
    $parentDir = Split-Path -Parent $targetPath
    if ($parentDir -and -not (Test-Path -LiteralPath $parentDir)) {
        New-Item -ItemType Directory -Path $parentDir -Force | Out-Null
    }

    if (Test-CommandExists "syft") {
        $r = Invoke-A06TimedCommand -FileName "syft" -ArgumentList @("scan", "dir:.", "-o", "cyclonedx-json=$targetPath") -TimeoutSec $AuditTimeoutSec
        if (-not $r.TimedOut -and -not $r.Error -and (Test-Path -LiteralPath $targetPath)) {
            Write-Host ("[OK] SBOM generated (syft): {0}" -f $targetPath) -ForegroundColor Green
            Set-A06MetaValue -Result $Result -Name "sbom" -Value ([pscustomobject]@{ status = "generated"; generator = "syft"; path = $targetPath })
            return
        }
    }

    # Node fallback: npm sbom (npm v9+). Network-zero: reads local lockfile / node_modules only.
    if ((Test-Path -LiteralPath "package.json") -and (Test-CommandExists "npm")) {
        $r = Invoke-A06TimedCommand -FileName "npm" -ArgumentList @("sbom", "--sbom-format=cyclonedx") -TimeoutSec $AuditTimeoutSec
        $trim = "$($r.Output)".Trim()
        if (-not $r.TimedOut -and -not $r.Error -and $r.ExitCode -eq 0 -and $trim.StartsWith("{")) {
            [IO.File]::WriteAllText($targetPath, $trim, (New-Object System.Text.UTF8Encoding($false)))
            Write-Host ("[OK] SBOM generated (npm sbom): {0}" -f $targetPath) -ForegroundColor Green
            Set-A06MetaValue -Result $Result -Name "sbom" -Value ([pscustomobject]@{ status = "generated"; generator = "npm sbom"; path = $targetPath })
            return
        }
    }

    Add-InspectionSkip -Result $Result -Id "A06-sbom" -Reason "SBOM generation skipped: no SBOM generator available (syft / npm sbom)"
    Set-A06MetaValue -Result $Result -Name "sbom" -Value ([pscustomobject]@{ status = "skipped"; generator = ""; path = "" })
    Write-Host "[SKIP] SBOM generation skipped: no SBOM generator (syft / npm sbom) available" -ForegroundColor Yellow
}
