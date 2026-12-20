# A01-AuthMissing.ps1 - auth missing candidate detection (A01)
# Rule: PowerShell 5.1 / UTF-8 BOM

function Invoke-A01AuthMissingCheck {
    param([psobject]$Result)
    $harnessRoot = Split-Path -Parent $PSScriptRoot
    if (-not $harnessRoot) { $harnessRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot) }
    $scannerCandidates = @(
        (Join-Path $PSScriptRoot "..\RouteScanner.psm1"),
        (Join-Path $PSScriptRoot "..\..\lib\RouteScanner.psm1"),
        (Join-Path $harnessRoot "lib\RouteScanner.psm1"),
        (Join-Path (Join-Path $harnessRoot "scripts") "review\RouteScanner.psm1"),
        "library\harness\lib\RouteScanner.psm1",
        "tools\agent\review\RouteScanner.psm1",
        (Join-Path $PSScriptRoot "RouteScanner.psm1")
    )
    # also try relative to review folder
    $reviewScannerCandidates = @(
        (Join-Path (Split-Path -Parent $PSScriptRoot) "..\lib\RouteScanner.psm1"),
        (Join-Path $PSScriptRoot "..\lib\RouteScanner.psm1")
    )
    $scannerCandidates = $reviewScannerCandidates + $scannerCandidates
    $scannerPath = $null; foreach ($c in $scannerCandidates) { if (Test-Path -LiteralPath $c) { $scannerPath = $c; break } }
    if ($scannerPath -and (Test-Path -LiteralPath $scannerPath)) { Import-Module $scannerPath -Force -ErrorAction SilentlyContinue }
    $routes = @()
    try { $routes = Get-RouteInventory -ProjectDir (Get-Location) } catch { $routes = @() }
    foreach ($r in $routes) {
        if (-not $r.HasAuthGuard) {
            Add-Tier2Candidate -Result $Result -Id "A01-auth-missing" -File $r.File -Line $r.Line -Note ("route without auth guard " + $r.Method + " " + $r.Path)
        }
    }
}
