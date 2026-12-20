<#
.SYNOPSIS
  check-proofread.ps1 — proofread patterns + invisible-char detection (no auto-delete)
.DESCRIPTION
  - Document files (*.md/*.txt): all proofread patterns (duplicate/half-width/simplified/similar/invisible)
  - Code/config files: invisible-char pattern only (detection; does not modify files)
  - -InvisibleOnly: doc+code but invisible pattern only (used by review-all)
  Exit: 0=OK (0 hits) / 1=hits found / 2=error
#>
param(
    [string]$TargetPath = ".",
    [string[]]$Include = @(),
    [switch]$DocsOnly,
    [switch]$CodeOnly,
    [switch]$InvisibleOnly,
    [switch]$Recheck
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$moduleCandidates = @(
    (Join-Path $PSScriptRoot "ProofreadPatterns.psm1"),
    (Join-Path (Split-Path -Parent $PSScriptRoot) "content\ProofreadPatterns.psm1"),
    "library\harness\content\ProofreadPatterns.psm1",
    "tools\agent\ProofreadPatterns.psm1",
    (Join-Path (Join-Path (Split-Path -Parent $PSScriptRoot) "scripts") "ProofreadPatterns.psm1")
)
$modulePath = $null
foreach ($c in $moduleCandidates) { if (Test-Path -LiteralPath $c) { $modulePath = $c; break } }
if (-not $modulePath) { $modulePath = $moduleCandidates[0] }
Import-Module $modulePath -Force

$tdCandidates = @(
    (Join-Path $PSScriptRoot "review\TierDefinition.psm1"),
    (Join-Path (Split-Path -Parent $PSScriptRoot) "review\TierDefinition.psm1"),
    (Join-Path $PSScriptRoot "..\review\TierDefinition.psm1"),
    "library\harness\review\TierDefinition.psm1",
    "tools\agent\review\TierDefinition.psm1",
    "scripts\review\TierDefinition.psm1"
)
$tdPath = $null; foreach ($c in $tdCandidates) { if (Test-Path -LiteralPath $c) { $tdPath = $c; break } }
$tdPatternsLoaded = $false
if ($tdPath -and (Test-Path -LiteralPath $tdPath)) {
    try { Import-Module $tdPath -Force -ErrorAction Stop; $tdPatternsLoaded = $true } catch {}
}

if (-not (Test-Path -LiteralPath $TargetPath)) {
    Write-Host "[NG] Target not found: $TargetPath" -ForegroundColor Red
    exit 2
}

$docExt = @(".md", ".txt")
$codeExt = @(
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".py", ".cs", ".go", ".java", ".rs", ".rb", ".php",
    ".json", ".yml", ".yaml", ".toml",
    ".ps1", ".psm1", ".vue", ".svelte", ".css", ".scss", ".html"
)
$skipDirRe = '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|bin|obj|dist|coverage|\.next)(\\|$)'

$patterns = @()
if ($tdPatternsLoaded -and (Get-Command Get-ProofreadPatterns -ErrorAction SilentlyContinue)) {
    try {
        $tdMap = Get-ProofreadPatterns
        foreach ($k in $tdMap.Keys) {
            $v = $tdMap[$k]
            $invisible = ($k -eq "invisible_char") -or ($v.description -eq "不可視文字")
            $patterns += @{
                Name = $v.description
                Re = $v.regex
                Category = $v.category
                Description = $v.description
                Invisible = $invisible
            }
        }
        Write-Host "[info] TierDefinition: loaded $($patterns.Count) proofread patterns" -ForegroundColor DarkGray
    } catch {}
}
if ($patterns.Count -eq 0) { $patterns = Get-AllProofreadPatterns }

# Ensure Invisible flag when coming from Get-AllProofreadPatterns
$patterns = @($patterns | ForEach-Object {
    $p = $_
    if ($null -eq $p.Invisible) {
        $p | Add-Member -NotePropertyName Invisible -NotePropertyValue ($p.Name -eq "不可視文字") -Force
    }
    $p
})

$invisiblePatterns = @($patterns | Where-Object { $_.Invisible })
$docPatterns = @($patterns)

function Test-IsDocFile {
    param([string]$Ext)
    return $docExt -contains $Ext.ToLower()
}
function Test-IsCodeFile {
    param([string]$Ext)
    return $codeExt -contains $Ext.ToLower()
}

function Format-InvisibleHitValues {
    param($RegexMatches)
    $parts = @()
    foreach ($m in $RegexMatches) {
        $ch = $m.Value
        if ($ch.Length -ge 1) {
            $parts += ("U+{0:X4}" -f [int][char]$ch[0])
        }
    }
    return ($parts -join ", ")
}

function Search-Files {
    param([string]$Root)
    $files = @()
    if ((Get-Item -LiteralPath $Root).PSIsContainer) {
        $all = @(Get-ChildItem -Path $Root -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
            $_.FullName -notmatch $skipDirRe
        })
        if ($Include -and $Include.Count -gt 0) {
            $files = @($all | Where-Object {
                $name = $_.Name
                ($Include | Where-Object { $name -like $_ }).Count -gt 0
            })
        } else {
            $files = @($all | Where-Object {
                $ext = $_.Extension.ToLower()
                if ($DocsOnly) { return (Test-IsDocFile $ext) }
                if ($CodeOnly) { return (Test-IsCodeFile $ext) }
                return ((Test-IsDocFile $ext) -or (Test-IsCodeFile $ext))
            })
        }
    } else {
        $files = @(Get-Item -LiteralPath $Root)
    }
    return $files
}

$targets = Search-Files -Root $TargetPath
if ($targets.Count -eq 0) {
    Write-Host "[SKIP] No target files for $TargetPath" -ForegroundColor Yellow
    exit 0
}

Write-Host "=== Proofread / Invisible Scan (detect-only) ===" -ForegroundColor Cyan
Write-Host ("Target: {0} ({1} files)" -f $TargetPath, $targets.Count)
if ($InvisibleOnly) {
    Write-Host ("Mode: InvisibleOnly — patterns: {0}" -f (($invisiblePatterns | ForEach-Object { $_.Name }) -join ", "))
} else {
    Write-Host ("Doc patterns: {0}" -f (($docPatterns | ForEach-Object { $_.Name }) -join ", "))
    Write-Host ("Code patterns: {0}" -f (($invisiblePatterns | ForEach-Object { $_.Name }) -join ", "))
}
Write-Host ""

$totalHits = 0
$docHits = 0
$codeHits = 0

foreach ($f in $targets) {
    $rel = $f.FullName
    try { $rel = $f.FullName.Substring((Get-Location).Path.Length + 1) } catch {}
    $ext = $f.Extension.ToLower()
    $isDoc = Test-IsDocFile $ext
    $isCode = Test-IsCodeFile $ext
    if (-not $isDoc -and -not $isCode) { continue }

    $usePatterns = if ($InvisibleOnly) { $invisiblePatterns } elseif ($isDoc) { $docPatterns } else { $invisiblePatterns }
    if ($usePatterns.Count -eq 0) { continue }

    $text = $null
    try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
    $lines = $text -split "`r?`n"
    foreach ($pat in $usePatterns) {
        $re = $pat.Re
        $cat = $pat.Category
        for ($i = 0; $i -lt $lines.Count; $i++) {
            $m = [regex]::Matches($lines[$i], $re)
            if ($m.Count -gt 0) {
                $totalHits += $m.Count
                if ($isDoc) { $docHits += $m.Count } else { $codeHits += $m.Count }
                $hits = if ($pat.Invisible) {
                    Format-InvisibleHitValues -RegexMatches $m
                } else {
                    ($m | ForEach-Object { $_.Value }) -join ", "
                }
                $prefix = if ($cat -eq "A") { "[A]" } elseif ($cat -eq "A/B") { "[A/B]" } else { "[$cat]" }
                $scope = if ($isDoc) { "doc" } else { "code" }
                Write-Host ("{0} [{1}] {2}:{3} {4} -> {5}" -f $prefix, $scope, $rel, ($i + 1), $pat.Name, $hits) -ForegroundColor $(if ($cat -eq "A") { "Red" } else { "Yellow" })
            }
        }
    }
}

Write-Host ""
Write-Host ("Summary: total={0} (doc={1}, code={2}) — detect-only, no files modified" -f $totalHits, $docHits, $codeHits) -ForegroundColor DarkGray
if ($totalHits -eq 0) {
    Write-Host "[OK] No proofread / invisible hits" -ForegroundColor Green
    exit 0
} else {
    if ($Recheck) {
        Write-Host ("[NG] Recheck failed: {0} hits remain" -f $totalHits) -ForegroundColor Red
        exit 1
    } else {
        Write-Host ("[NG] Found {0} hits (detection only; fix manually or decide policy later)" -f $totalHits) -ForegroundColor Red
        exit 1
    }
}
