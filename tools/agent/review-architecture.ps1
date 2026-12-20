<#
.SYNOPSIS
  review-architecture.ps1 — layer dependency violation check
.DESCRIPTION
  Checks docs/architecture-rules.json, runs dependency-cruiser / import-linter if available,
  otherwise falls back to simple grep for dummy test verification.
  .NET / Go: primary detection is forbidden-list grep; optional go-arch-lint when installed.
  Findings matching docs/architecture-rules.json allowed[] (reason required) are suppressed
  and are not re-reported as Tier1/Tier2 on subsequent runs.
  Exit: 0=OK/SKIP / 1=violation / 2=error
  Default -FailOn critical (ADR-007). Findings are 警告 so default does not fail; -FailOn warning does.
#>
param(
    [string]$ProjectDir=".",
    [ValidateSet("critical","warning")][string]$FailOn="critical"
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

if (-not (Test-Path -LiteralPath $ProjectDir)) { Write-Host "[NG] ProjectDir not found: $ProjectDir" -ForegroundColor Red; exit 2 }
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
$origLoc = (Get-Location).Path
Set-Location -LiteralPath $ProjectDir
$harnessRoot = Split-Path -Parent $PSScriptRoot
if (-not $harnessRoot) { $harnessRoot = "library\harness" }
$reviewCommonPath = Join-Path $PSScriptRoot "ReviewCommon.psm1"
if (-not (Test-Path -LiteralPath $reviewCommonPath)) { $reviewCommonPath = Join-Path $PSScriptRoot "review\ReviewCommon.psm1" }
if (-not (Test-Path -LiteralPath $reviewCommonPath)) { $reviewCommonPath = Join-Path $harnessRoot "review\ReviewCommon.psm1" }
Import-Module $reviewCommonPath -Force
$tdPath = Join-Path $PSScriptRoot "TierDefinition.psm1"
if (-not (Test-Path -LiteralPath $tdPath)) { $tdPath = Join-Path $PSScriptRoot "review\TierDefinition.psm1" }
if (-not (Test-Path -LiteralPath $tdPath)) { $tdPath = Join-Path $harnessRoot "review\TierDefinition.psm1" }
if (Test-Path -LiteralPath $tdPath) { Import-Module $tdPath -Force }
# TierDefinition single source: demonstrate tier/language lookup
try {
    $tierA01 = Get-TierForItem "A01"
    $langsForT2 = @()
    foreach ($lang in @("python","javascript","go","dotnet")) {
        $def = Get-TierDefinition
        if ($def.language_coverage[$lang] -and $def.language_coverage[$lang]["T2"] -contains "A01") { $langsForT2 += $lang }
    }
    if ($tierA01) { Write-Host "[info] TierDefinition: A01 tier $tierA01, T2 langs: $($langsForT2 -join ',')" -ForegroundColor DarkGray }
} catch {}
function Test-CommandExists { param([string]$Cmd) return [bool](Get-Command $Cmd -ErrorAction SilentlyContinue) }

function Normalize-ArchPath {
    param([string]$PathValue)
    if (-not $PathValue) { return "" }
    return ((($PathValue -replace '^\^','' -replace '^\.\/','') -replace '\\','/').Trim())
}

function Get-ArchForbiddenPairs {
    param($Section)
    $pairs = @()
    if (-not $Section) { return $pairs }
    if ($Section.forbidden) {
        foreach ($fb in @($Section.forbidden)) {
            $fromPat = $fb.from; if ($fb.from -and $fb.from.path) { $fromPat = $fb.from.path }
            $toPat = $fb.to; if ($fb.to -and $fb.to.path) { $toPat = $fb.to.path }
            if ($fromPat -and $toPat) {
                $pairs += [pscustomobject]@{ from = "$fromPat"; to = "$toPat" }
            }
        }
    }
    return $pairs
}

function Get-ArchAllowedList {
    param($Rules)
    $list = @()
    if (-not $Rules) { return $list }
    if ($Rules.allowed) { $list += @($Rules.allowed) }
    foreach ($secName in @("dependency-cruiser", "import-linter", "dotnet", "go")) {
        $sec = $null
        try { $sec = $Rules.$secName } catch { $sec = $null }
        if ($sec -and $sec.allowed) { $list += @($sec.allowed) }
    }
    return @($list)
}

function Test-ArchIsAllowed {
    param(
        [object[]]$Allowed,
        [string]$File = "",
        [string]$From = "",
        [string]$To = ""
    )
    if (-not $Allowed -or $Allowed.Count -eq 0) { return $false }
    $fileN = Normalize-ArchPath $File
    $fromN = Normalize-ArchPath $From
    $toN = Normalize-ArchPath $To
    foreach ($a in $Allowed) {
        $reason = ""
        try { $reason = [string]$a.reason } catch { $reason = "" }
        if (-not $reason -or -not $reason.Trim()) { continue } # reason 必須。無ければ抑止しない

        $aFile = ""
        $aFrom = ""
        $aTo = ""
        try { $aFile = Normalize-ArchPath ([string]$a.file) } catch {}
        try {
            if ($a.from -and $a.from.path) { $aFrom = Normalize-ArchPath ([string]$a.from.path) }
            elseif ($a.from) { $aFrom = Normalize-ArchPath ([string]$a.from) }
        } catch {}
        try {
            if ($a.to -and $a.to.path) { $aTo = Normalize-ArchPath ([string]$a.to.path) }
            elseif ($a.to) { $aTo = Normalize-ArchPath ([string]$a.to) }
        } catch {}

        if (-not $aFile -and -not $aFrom -and -not $aTo) { continue }

        if ($aFile) {
            if (-not $fileN) { continue }
            if ($fileN -ne $aFile -and $fileN -notlike "*$aFile*" -and $aFile -notlike "*$fileN*") { continue }
        }
        if ($aFrom) {
            $fromOk = $false
            if ($fromN -and (($fromN -like "*$aFrom*") -or ($aFrom -like "*$fromN*"))) { $fromOk = $true }
            if (-not $fromOk -and $fileN -and ($fileN -like "*$aFrom*")) { $fromOk = $true }
            if (-not $fromOk) { continue }
        }
        if ($aTo) {
            $toOk = $false
            if ($toN -and (($toN -like "*$aTo*") -or ($aTo -like "*$toN*"))) { $toOk = $true }
            if (-not $toOk -and $toN) {
                $toKw = ($aTo -split '[/\\.]')[-1]
                if ($toKw -and ($toN -like "*$toKw*")) { $toOk = $true }
            }
            if (-not $toOk) { continue }
        }
        return $true
    }
    return $false
}

function Add-ArchFinding {
    param(
        [Parameter(Mandatory)][psobject]$Result,
        [string]$File = "",
        [string]$From = "",
        [string]$To = "",
        [string]$Detail = ""
    )
    if (Test-ArchIsAllowed -Allowed $script:ArchAllowed -File $File -From $From -To $To) {
        $script:ArchSuppressedCount++
        return $false
    }
    if (-not $Detail) {
        $Detail = "forbidden $(Normalize-ArchPath $From) -> $(Normalize-ArchPath $To)"
    }
    Add-Tier1Finding -Result $Result -Id "ARCH-layer-violation" -Severity "警告" -File $File -Line 0 -Detail $Detail
    return $true
}

function Test-ArchForbiddenGrep {
    param(
        [psobject]$Result,
        [object[]]$Forbidden,
        [string[]]$Extensions,
        [string]$ImportHintRegex
    )
    $found = $false
    if (-not $Forbidden -or $Forbidden.Count -eq 0) { return $false }
    $allFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
        $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|bin|obj)(\\|$)'
    } | Where-Object { $Extensions -contains $_.Extension.ToLower() })
    foreach ($fb in $Forbidden) {
        $fromNorm = Normalize-ArchPath "$($fb.from)"
        $toNorm = Normalize-ArchPath "$($fb.to)"
        $toKeyword = ($toNorm -split '[/\\.]')[-1]
        foreach ($f in $allFiles) {
            $rel = $f.FullName.Substring((Get-Location).Path.Length + 1)
            $relNorm = $rel -replace '\\','/'
            if ($relNorm -notlike "*$fromNorm*") { continue }
            $content = $null; try { $content = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
            $hitsTo = $content -match [regex]::Escape($toNorm) -or ($toKeyword -and $content -match [regex]::Escape($toKeyword))
            if (-not $hitsTo) { continue }
            $hasImport = $true
            if ($ImportHintRegex) { $hasImport = $content -match $ImportHintRegex }
            if ($hasImport) {
                if (Add-ArchFinding -Result $Result -File $rel -From $fromNorm -To $toNorm -Detail ("forbidden $($fromNorm) -> $($toNorm)")) {
                    $found = $true
                }
            }
        }
    }
    return $found
}

$result = New-ReviewResult -Tool "review-architecture"
$script:ArchAllowed = @()
$script:ArchSuppressedCount = 0
$rulesPath = Join-Path (Get-Location) "docs\architecture-rules.json"
if (-not (Test-Path -LiteralPath $rulesPath)) {
    Write-Host "[SKIP] docs/architecture-rules.json not found — no rules defined (manual review)" -ForegroundColor Yellow
    $outPath = Join-Path (Get-Location) "docs\.review-architecture.json"
    Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
    Write-ReviewSummary -Result $result -FailOn $FailOn
    exit 0
}

Write-Host "[info] Found $rulesPath" -ForegroundColor Cyan
$rules = $null
try {
    $rules = Get-Content -Raw -Encoding UTF8 -LiteralPath $rulesPath | ConvertFrom-Json -ErrorAction Stop
} catch {
    Write-Host "[WARN] JSON parse failed: $($_.Exception.Message)" -ForegroundColor Yellow
    Add-InspectionError -Result $result -Id "architecture-rules-parse" -Reason ("docs/architecture-rules.json parse failed: {0}" -f $_.Exception.Message)
    $outPath = Join-Path (Get-Location) "docs\.review-architecture.json"
    $null = Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
    Write-ReviewSummary -Result $result -FailOn $FailOn
    exit 2
}
if ($null -eq $rules) {
    Add-InspectionError -Result $result -Id "architecture-rules-empty" -Reason "docs/architecture-rules.json parsed to null"
    $outPath = Join-Path (Get-Location) "docs\.review-architecture.json"
    $null = Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
    Write-ReviewSummary -Result $result -FailOn $FailOn
    exit 2
}

$script:ArchAllowed = @(Get-ArchAllowedList -Rules $rules)
if ($script:ArchAllowed.Count -gt 0) {
    Write-Host ("[info] allowed[] entries: {0} (reason-required; matching findings are suppressed, not re-reported)" -f $script:ArchAllowed.Count) -ForegroundColor DarkGray
}

$hasViolation = $false

# --- JS/TS via dependency-cruiser ---
$hasDepCruiserConfig = $false
if ($rules -and $rules.'dependency-cruiser') { $hasDepCruiserConfig = $true }
if ($hasDepCruiserConfig) {
    $hasDepCruiser = Test-CommandExists "depcruise" -or Test-CommandExists "dependency-cruiser" -or (Test-Path "node_modules\.bin\depcruise.cmd") -or (Test-Path "node_modules/.bin/depcruise")
    if ($hasDepCruiser) {
        Write-Host "[info] Running dependency-cruiser..." -ForegroundColor Cyan
        try {
            $tmpConfig = Join-Path ([System.IO.Path]::GetTempPath()) ("depcruise-" + [guid]::NewGuid().ToString("N").Substring(0,8) + ".json")
            ($rules.'dependency-cruiser' | ConvertTo-Json -Depth 10) | Set-Content -LiteralPath $tmpConfig -Encoding UTF8
            $depcruiseCmd = "depcruise"
            if (Test-Path "node_modules\.bin\depcruise.cmd") { $depcruiseCmd = "node_modules\.bin\depcruise.cmd" }
            elseif (Test-Path "node_modules/.bin/depcruise") { $depcruiseCmd = "node_modules/.bin/depcruise" }
            $out = & $depcruiseCmd --config $tmpConfig --output-type json src 2>&1 | Out-String
            if ($out.Trim()) {
                $dc = $null; try { $dc = $out | ConvertFrom-Json -ErrorAction Stop } catch {}
                if ($dc -and $dc.summary -and $dc.summary.violations) {
                    foreach ($v in $dc.summary.violations) {
                        $ruleName = ""
                        try { $ruleName = [string]$v.rule.name } catch {}
                        $detail = if ($ruleName) { "forbidden: $($v.from) -> $($v.to) via $ruleName" } else { "forbidden: $($v.from) -> $($v.to)" }
                        if (Add-ArchFinding -Result $result -File $v.from -From $v.from -To $v.to -Detail $detail) { $hasViolation = $true }
                    }
                } elseif ($dc -and $dc.violations) {
                    foreach ($v in $dc.violations) {
                        if (Add-ArchFinding -Result $result -File $v.from -From $v.from -To $v.to -Detail ("$($v.from) -> $($v.to)")) { $hasViolation = $true }
                    }
                }
            }
            Remove-Item -LiteralPath $tmpConfig -Force -ErrorAction SilentlyContinue
        } catch {
            Write-Host "[WARN] dependency-cruiser failed: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    } else {
        Write-Host "[SKIP] dependency-cruiser not installed" -ForegroundColor Yellow
    }
}

# --- Python via import-linter ---
$hasImportLinterConfig = $false
if ($rules -and $rules.'import-linter') { $hasImportLinterConfig = $true }
if ($hasImportLinterConfig) {
    if (Test-CommandExists "lint-imports") {
        Write-Host "[info] Running import-linter..." -ForegroundColor Cyan
        try {
            $out = & lint-imports 2>&1 | Out-String
            if ($out -match "FAILED|violation|error" -and $LASTEXITCODE -ne 0) {
                $anyAdded = $false
                foreach ($line in ($out -split "`r?`n" | Where-Object { $_ -match "import" -and $_ -match "domain|application" })) {
                    # best-effort from/to extraction for allowed matching
                    $fromGuess = ""; $toGuess = ""
                    if ($line -match '(?i)from\s+(\S+)\s+.*?(?:to|import)\s+(\S+)') { $fromGuess = $Matches[1]; $toGuess = $Matches[2] }
                    if (Add-ArchFinding -Result $result -File "import-linter" -From $fromGuess -To $toGuess -Detail $line.Trim()) {
                        $hasViolation = $true
                        $anyAdded = $true
                    }
                }
                if (-not $anyAdded -and $script:ArchSuppressedCount -eq 0) {
                    if (Add-ArchFinding -Result $result -File "import-linter" -Detail "import-linter contract violation") { $hasViolation = $true }
                }
            }
        } catch {
            Write-Host "[WARN] import-linter failed: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    } else {
        Write-Host "[SKIP] import-linter not installed (lint-imports)" -ForegroundColor Yellow
    }
}

# --- .NET: forbidden grep primary; ArchUnitNET optional note (future when NuGet present) ---
if ($rules -and $rules.dotnet) {
    $dotnetForbidden = @(Get-ArchForbiddenPairs -Section $rules.dotnet)
    $hasDotnet = Test-CommandExists "dotnet"
    $archUnit = $false
    try { if ($rules.dotnet.archUnit -eq $true) { $archUnit = $true } } catch {}
    if ($dotnetForbidden.Count -gt 0) {
        Write-Host "[info] .NET forbidden-rule grep on .cs files..." -ForegroundColor Cyan
        if (Test-ArchForbiddenGrep -Result $result -Forbidden $dotnetForbidden -Extensions @(".cs") -ImportHintRegex '(?m)^\s*using\s+|namespace\s+') {
            $hasViolation = $true
        } else {
            Write-Host "[info] .NET forbidden grep: no violation found" -ForegroundColor Green
        }
    }
    if ($hasDotnet -and $archUnit) {
        Write-Host "[info] ArchUnitNET path available (dotnet present, archUnit=true) — full package-based run is optional/future; using forbidden grep as primary" -ForegroundColor Cyan
    }
    if ($dotnetForbidden.Count -eq 0 -and -not ($hasDotnet -and $archUnit)) {
        Write-Host "[SKIP] .NET rules present but no forbidden list and no ArchUnitNET path" -ForegroundColor Yellow
    } elseif ($dotnetForbidden.Count -eq 0 -and $hasDotnet -and $archUnit) {
        Write-Host "[SKIP] ArchUnitNET full run not implemented (no NuGet scaffold); add dotnet.forbidden for grep detection" -ForegroundColor Yellow
    }
}

# --- Go: forbidden grep primary; optional go-arch-lint ---
if ($rules -and $rules.go) {
    $goForbidden = @(Get-ArchForbiddenPairs -Section $rules.go)
    $ranGoTool = $false
    if ($goForbidden.Count -gt 0) {
        Write-Host "[info] Go forbidden-rule grep on .go files..." -ForegroundColor Cyan
        if (Test-ArchForbiddenGrep -Result $result -Forbidden $goForbidden -Extensions @(".go") -ImportHintRegex '(?m)^\s*import\s+(\(|"|`)') {
            $hasViolation = $true
        } else {
            Write-Host "[info] Go forbidden grep: no violation found" -ForegroundColor Green
        }
    }
    $archLintFile = $null
    try { if ($rules.go.archLintFile) { $archLintFile = [string]$rules.go.archLintFile } } catch {}
    if ((Test-CommandExists "go-arch-lint") -and $archLintFile -and (Test-Path -LiteralPath $archLintFile)) {
        Write-Host "[info] Running go-arch-lint check -c $archLintFile ..." -ForegroundColor Cyan
        $ranGoTool = $true
        try {
            $out = & go-arch-lint check -c $archLintFile 2>&1 | Out-String
            if ($LASTEXITCODE -ne 0) {
                $trim = ($out.Trim() -replace '\s+',' ')
                $detail = "go-arch-lint: " + $trim.Substring(0, [Math]::Min(200, $trim.Length))
                if (Add-ArchFinding -Result $result -File $archLintFile -Detail $detail) { $hasViolation = $true }
            }
        } catch {
            Write-Host "[WARN] go-arch-lint failed: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    } elseif ((Test-CommandExists "go-arch-lint") -and $rules.go.components) {
        Write-Host "[info] go-arch-lint present; generating temp config from rules.go components/deps..." -ForegroundColor Cyan
        try {
            $tmpYml = Join-Path ([System.IO.Path]::GetTempPath()) ("go-arch-lint-" + [guid]::NewGuid().ToString("N").Substring(0,8) + ".yml")
            $yml = @("version: 1", "workdir: .", "components:")
            $comps = $rules.go.components
            if ($comps) {
                $comps.PSObject.Properties | ForEach-Object {
                    $yml += "  $($_.Name):"
                    $yml += "    in: $($_.Value.in)"
                }
            }
            if ($rules.go.deps) {
                $yml += "deps:"
                $rules.go.deps.PSObject.Properties | ForEach-Object {
                    $yml += "  $($_.Name):"
                    $may = $_.Value.mayDependOn
                    if ($may) { $yml += "    mayDependOn: [$($may -join ', ')]" }
                }
            }
            ($yml -join "`n") | Set-Content -LiteralPath $tmpYml -Encoding UTF8
            $out = & go-arch-lint check -c $tmpYml 2>&1 | Out-String
            $ranGoTool = $true
            if ($LASTEXITCODE -ne 0) {
                if (Add-ArchFinding -Result $result -File "go-arch-lint" -Detail "go-arch-lint violation (generated config)") { $hasViolation = $true }
            }
            Remove-Item -LiteralPath $tmpYml -Force -ErrorAction SilentlyContinue
        } catch {
            Write-Host "[WARN] go-arch-lint generated run failed: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
    if ($goForbidden.Count -eq 0 -and -not $ranGoTool -and -not (Test-CommandExists "go-arch-lint")) {
        Write-Host "[SKIP] Go rules present but no forbidden list and go-arch-lint not installed" -ForegroundColor Yellow
    } elseif ($goForbidden.Count -eq 0 -and -not $ranGoTool) {
        Write-Host "[SKIP] Go rules present but no forbidden/archLintFile/components to run" -ForegroundColor Yellow
    }
}

# --- Fallback grep for dummy test (when tools not installed but rules exist) ---
if (-not $hasViolation -and $rules) {
    $forbidden = @()
    if ($rules.'dependency-cruiser' -and $rules.'dependency-cruiser'.forbidden) { $forbidden += @($rules.'dependency-cruiser'.forbidden) }
    if ($rules.'import-linter' -and $rules.'import-linter'.contracts) {
        foreach ($c in $rules.'import-linter'.contracts) {
            if ($c.forbidden) { foreach ($f in $c.forbidden) { $forbidden += [pscustomobject]@{ from=@{path=$f.from}; to=@{path=$f.to} } } }
        }
    }
    if ($forbidden.Count -eq 0 -and $rules.forbidden) { $forbidden = @($rules.forbidden) }

    if ($forbidden.Count -gt 0) {
        $allFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__)(\\|$)' } | Where-Object { $_.Extension -match '\.(ts|js|py)$' })
        foreach ($fb in $forbidden) {
            $fromPat = $fb.from.path; if (-not $fromPat) { $fromPat = $fb.from }
            $toPat = $fb.to.path; if (-not $toPat) { $toPat = $fb.to }
            $fromNorm = Normalize-ArchPath "$fromPat"
            $toNorm = Normalize-ArchPath "$toPat"
            $toKeywordSlash = ($toNorm -split '/')[-1]
            foreach ($f in $allFiles) {
                $rel = $f.FullName.Substring((Get-Location).Path.Length + 1)
                $relNorm = $rel -replace '\\','/'
                if ($relNorm -notlike "*$fromNorm*") { continue }
                $content = $null; try { $content = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
                if ($content -match [regex]::Escape($toNorm) -or $content -match [regex]::Escape($toKeywordSlash) -or $content -like "*$toKeywordSlash*") {
                    $hasImport = $content -match "from\s+" -or $content -match "import" -or $content -match "require\("
                    if ($hasImport) {
                        if (Add-ArchFinding -Result $result -File $rel -From $fromNorm -To $toNorm -Detail ("forbidden $($fromNorm) -> $($toNorm)")) { $hasViolation = $true }
                    } elseif ($relNorm -like "*domain*" -and $content -match "infrastructure") {
                        if (Add-ArchFinding -Result $result -File $rel -From $fromNorm -To $toNorm -Detail ("forbidden $($fromNorm) -> $($toNorm) (keyword)")) { $hasViolation = $true }
                    }
                }
            }
        }
        if (-not $hasViolation) {
            Write-Host "[info] Fallback grep: no violation found" -ForegroundColor Green
        }
    }
}

if ($script:ArchSuppressedCount -gt 0) {
    Write-Host ("[info] Suppressed {0} finding(s) via allowed[] — not listed as Tier1 (declare once, stay silent)" -f $script:ArchSuppressedCount) -ForegroundColor DarkGray
    try {
        $result.meta | Add-Member -NotePropertyName allowed_suppressed_count -NotePropertyValue $script:ArchSuppressedCount -Force
    } catch {}
}

$outPath = Join-Path (Get-Location) "docs\.review-architecture.json"
Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
Write-ReviewSummary -Result $result -FailOn $FailOn
Set-Location -LiteralPath $origLoc
$code = Get-ExitCode -Result $result -FailOn $FailOn
exit $code
