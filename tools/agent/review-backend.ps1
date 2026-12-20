<#
.SYNOPSIS
  review-backend.ps1 — backend pitfalls Tier1 checks (grep-based)
.DESCRIPTION
  Covers env-pitfalls.md items that are grep-able:
  - migration irreversible (DROP without down)
  - env default production secret
  - destructive rm -rf in scripts/ci
  Exit: 0=OK / 1=重大 / 2=error
  Default -FailOn critical (ADR-007). -FailOn warning also fails on 警告.
#>
param(
    [string]$ProjectDir=".",
    [switch]$Fast,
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
$reviewCommonCandidates = @(
    (Join-Path $PSScriptRoot "ReviewCommon.psm1"),
    (Join-Path $harnessRoot "review\ReviewCommon.psm1"),
    (Join-Path (Join-Path $harnessRoot "scripts") "review\ReviewCommon.psm1"),
    "library\harness\review\ReviewCommon.psm1",
    (Join-Path $PSScriptRoot "review\ReviewCommon.psm1")
)
$reviewCommonPath = $null
foreach ($c in $reviewCommonCandidates) { if (Test-Path -LiteralPath $c) { $reviewCommonPath = $c; break } }
if (-not $reviewCommonPath) { $reviewCommonPath = $reviewCommonCandidates[0] }
Import-Module $reviewCommonPath -Force
$tdPath = Join-Path $PSScriptRoot "TierDefinition.psm1"
if (-not (Test-Path -LiteralPath $tdPath)) { $tdPath = Join-Path $harnessRoot "review\TierDefinition.psm1" }
if (Test-Path -LiteralPath $tdPath) { Import-Module $tdPath -Force }
$backendPatterns = $null
try { $backendPatterns = Get-BackendPatterns } catch { $backendPatterns = $null }
if ($backendPatterns) { Write-Host "[info] TierDefinition: backend patterns $($backendPatterns.Count) loaded" -ForegroundColor DarkGray }

$result = New-ReviewResult -Tool "review-backend"

# ライブラリ配布物(マニフェスト + パターン定義文書)は destructive 走査から除外する。
# ユーザーが tools/agent 等に後置きしたファイルはマニフェストに無いので引き続き検出対象。
$script:LibraryExcludeExact = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
$script:LibraryExcludePrefixes = @(
    'docs/templates/'
)
$manifestPath = Join-Path (Get-Location) (Join-Path "docs" (Join-Path "templates" ".library-manifest.json"))
if (Test-Path -LiteralPath $manifestPath) {
    try {
        $mf = [System.IO.File]::ReadAllText($manifestPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        foreach ($entry in @($mf.files)) {
            $p = ("$($entry.path)" -replace '\\', '/').TrimStart('/')
            if ($p) { [void]$script:LibraryExcludeExact.Add($p) }
        }
    } catch { }
}
# マニフェスト欠落時・パターン定義そのもの用のフォールバック
foreach ($fb in @(
    'docs/spec/tier-definition.yaml',
    'docs/spec/tier-definition.yml'
)) { [void]$script:LibraryExcludeExact.Add($fb) }

function Test-IsLibraryDistributedPath {
    param([string]$Rel)
    if (-not $Rel) { return $false }
    $fwd = (($Rel -replace '\\', '/').TrimStart('/'))
    if ($fwd -match '(^|/)review-backend\.ps1$') { return $true }
    if ($script:LibraryExcludeExact.Contains($fwd)) { return $true }
    foreach ($pref in @($script:LibraryExcludePrefixes)) {
        if ($fwd.StartsWith($pref, [StringComparison]::OrdinalIgnoreCase)) { return $true }
    }
    return $false
}

function Get-TargetFiles {
    param([string]$Pattern)
    $rootLen = (Get-Location).Path.Length + 1
    return @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
        $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|dist|build|\.next)(\\|$)'
    } | Where-Object { $_.Name -match $Pattern -or $_.FullName -match $Pattern } | ForEach-Object { $_.FullName.Substring($rootLen) })
}

# --- Extract grep-able items from env-pitfalls.md ---
# For record: what we cover vs what we skip (see task acceptance)
Write-Host "[info] Backend Tier1 scope: migration DROP, env default secret, rm -rf" -ForegroundColor Cyan
Write-Host "[info] Skipped (Tier3 manual): N+1, OpenAPI contract, etc." -ForegroundColor Yellow

# 1. Migration irreversible: DROP TABLE/COLUMN without down/downgrade
$migrationPat = 'DROP\s+(TABLE|COLUMN)'
if ($backendPatterns -and $backendPatterns["migration_irreversible"] -and $backendPatterns["migration_irreversible"].regex) { $migrationPat = $backendPatterns["migration_irreversible"].regex }
$migFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
    $_.Name -match 'migration|alembic|migrate' -or $_.FullName -match 'migrations'
} | Where-Object { $_.Extension -match '\.(py|js|ts|sql)$' })
foreach ($f in $migFiles) {
    $rel = $f.FullName.Substring((Get-Location).Path.Length + 1)
    $text = $null; try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
    if ($text -match $migrationPat) {
        $hasDown = $text -match 'def\s+downgrade|def\s+down|function\s+down|down\s*\(|downgrade\s*\('
        if (-not $hasDown) {
            $lines = $text -split "`r?`n"
            for ($i=0; $i -lt $lines.Count; $i++) {
                if ($lines[$i] -match $migrationPat) {
                    Add-Tier1Finding -Result $result -Id "BACKEND-migration-irreversible" -Severity "警告" -File $rel -Line ($i+1) -Detail "DROP without down/downgrade"
                    break
                }
            }
        }
    }
}

# 2. Env default production secret: os.environ.get("KEY", "hardcoded-secret")
# go/dotnet keys in TierDefinition are stubs (Getenv has no default arg) — do not wire them here.
$envPyPat = 'os\.environ\.get\s*\(\s*["'']([^"'']+)["'']\s*,\s*["'']([^"'']+)["'']\s*\)'
$envJsPat = 'process\.env\.(\w+)\s*\|\|\s*["'']([^"'']+)["'']'
$secretWordPat = '(?i)\b(secret|password|passwd|pwd|key|token)\b'
if ($backendPatterns -and $backendPatterns["env_default_secret"] -and $backendPatterns["env_default_secret"].patterns_regex) {
    $pr = $backendPatterns["env_default_secret"].patterns_regex
    if ($pr -is [hashtable] -and $pr["python"]) { $envPyPat = $pr["python"] }
    if ($pr -is [hashtable] -and $pr["javascript"]) { $envJsPat = $pr["javascript"] }
}
$allFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
    $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__)(\\|$)'
} | Where-Object { $_.Extension -match '\.(py|js|ts|go|java|rb|php)$' })
foreach ($f in $allFiles) {
    $rel = $f.FullName.Substring((Get-Location).Path.Length + 1)
    $text = $null; try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
    $lines = $text -split "`r?`n"
    for ($i=0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        if ($line -match $envPyPat) {
            $envName = $Matches[1]
            $defVal = $Matches[2]
            if ($defVal -match $secretWordPat -and $defVal.Length -gt 3) {
                Add-Tier1Finding -Result $result -Id "BACKEND-env-default-secret" -Severity "重大" -File $rel -Line ($i+1) -Detail ("env default contains secret: $envName -> $defVal")
            }
        }
        if ($line -match $envJsPat) {
            $envName2 = $Matches[1]
            $defVal2 = $Matches[2]
            if ($defVal2 -match $secretWordPat -and $defVal2.Length -gt 3) {
                Add-Tier1Finding -Result $result -Id "BACKEND-env-default-secret" -Severity "重大" -File $rel -Line ($i+1) -Detail ("Node env fallback secret: $envName2 -> $defVal2")
            }
        }
    }
}

# 3. Destructive rm -rf in scripts/ci
$rmPat = 'rm\s+-rf'
$dropDbPat = 'DROP\s+DATABASE'
if ($backendPatterns -and $backendPatterns["destructive_rm"] -and $backendPatterns["destructive_rm"].regex) { $rmPat = $backendPatterns["destructive_rm"].regex }
if ($backendPatterns -and $backendPatterns["drop_database"] -and $backendPatterns["drop_database"].regex) { $dropDbPat = $backendPatterns["drop_database"].regex }
if ($backendPatterns -and $backendPatterns["destructive_rm"].patterns_regex) {
    $tmpRm = $backendPatterns["destructive_rm"].patterns_regex
    if ($tmpRm -is [string]) { $rmPat = $tmpRm }
}
if ($backendPatterns -and $backendPatterns["drop_database"].patterns_regex) {
    $tmpDb = $backendPatterns["drop_database"].patterns_regex
    if ($tmpDb -is [string]) { $dropDbPat = $tmpDb }
}
$dangerFiles = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
    $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|dist|build|\.next)(\\|$)' -and (
        $_.FullName -match '\\(\.github|scripts|ci|Dockerfile|Makefile)' -or $_.Name -match '\.(sh|ps1|yml|yaml|Dockerfile)$'
    )
})
foreach ($f in $dangerFiles) {
    $rel = $f.FullName.Substring((Get-Location).Path.Length + 1)
    if (Test-IsLibraryDistributedPath -Rel $rel) { continue }
    $text = $null; try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
    $lines = $text -split "`r?`n"
    for ($i=0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match $rmPat -and $lines[$i] -notmatch '^\s*#') {
            Add-Tier1Finding -Result $result -Id "BACKEND-destructive-rm" -Severity "警告" -File $rel -Line ($i+1) -Detail ("rm -rf detected: $($lines[$i].Trim())")
        }
        if ($lines[$i] -match $dropDbPat) {
            Add-Tier1Finding -Result $result -Id "BACKEND-destructive-dropdb" -Severity "重大" -File $rel -Line ($i+1) -Detail "DROP DATABASE"
        }
    }
}

$outPath = Join-Path (Get-Location) "docs\.review-backend.json"
Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
Write-ReviewSummary -Result $result -FailOn $FailOn
Set-Location -LiteralPath $origLoc
$code = Get-ExitCode -Result $result -FailOn $FailOn
exit $code