<#
.SYNOPSIS
  review-security.ps1 — OWASP Tier1/Tier2 (partial) deterministic checks (orchestrator)
.DESCRIPTION
  Thin orchestrator. Delegates to checks/*.ps1 and ScanSecretsWrapper.ps1.
  Exit: 0=OK / 1=重大あり / 2=実行エラー
  Default -FailOn critical (ADR-007). -FailOn warning also fails on 警告.
  A06 also runs a license audit (high-risk license = warning severity; skipped when no scanner) and, only with -GenerateSbom / -SbomOut, an opt-in SBOM export.
#>
param(
    [string]$ProjectDir=".",
    [switch]$Fast,
    [ValidateSet("critical","warning")][string]$FailOn="critical",
    [switch]$GenerateSbom,
    [string]$SbomOut="",
    [string]$LicensePolicyPath=""
)
$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
if (-not (Test-Path -LiteralPath $ProjectDir)) { Write-Host "[NG] ProjectDir not found: $ProjectDir" -ForegroundColor Red; exit 2 }
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
if ($LicensePolicyPath -and (Test-Path -LiteralPath $LicensePolicyPath)) {
    $LicensePolicyPath = (Resolve-Path -LiteralPath $LicensePolicyPath).Path
}
if ($SbomOut -and [System.IO.Path]::IsPathRooted($SbomOut) -eq $false) {
    $SbomOut = [System.IO.Path]::GetFullPath($SbomOut)
}
$origLoc = (Get-Location).Path
Set-Location -LiteralPath $ProjectDir
$harnessRoot = Split-Path -Parent $PSScriptRoot
if (-not $harnessRoot) { $harnessRoot = "library\harness" }
$rcCandidates = @((Join-Path $PSScriptRoot "ReviewCommon.psm1"),(Join-Path $PSScriptRoot "review\ReviewCommon.psm1"),(Join-Path $harnessRoot "review\ReviewCommon.psm1"),"tools\agent\review\ReviewCommon.psm1",(Join-Path (Join-Path $harnessRoot "scripts") "review\ReviewCommon.psm1"),"library\harness\review\ReviewCommon.psm1","scripts\review\ReviewCommon.psm1")
$rcPath = $null; foreach ($c in $rcCandidates) { if (Test-Path -LiteralPath $c) { $rcPath=$c; break } }
if (-not $rcPath) { $rcPath=$rcCandidates[0] }
Import-Module $rcPath -Force
$tdPath = Join-Path $PSScriptRoot "TierDefinition.psm1"
if (-not (Test-Path -LiteralPath $tdPath)) { $tdPath=Join-Path $PSScriptRoot "review\TierDefinition.psm1" }; if (-not (Test-Path -LiteralPath $tdPath)) { $tdPath=Join-Path $harnessRoot "review\TierDefinition.psm1" }; if (-not (Test-Path -LiteralPath $tdPath)) { $tdPath="tools\agent\review\TierDefinition.psm1" }
if (Test-Path -LiteralPath $tdPath) { Import-Module $tdPath -Force }
$commonPath = Join-Path $PSScriptRoot "ReviewSecurityCommon.psm1"
if (-not (Test-Path -LiteralPath $commonPath)) { $commonPath=Join-Path $PSScriptRoot "review\ReviewSecurityCommon.psm1" }; if (-not (Test-Path -LiteralPath $commonPath)) { $commonPath=Join-Path $harnessRoot "review\ReviewSecurityCommon.psm1" }
if (Test-Path -LiteralPath $commonPath) { Import-Module $commonPath -Force }
$result = New-ReviewResult -Tool "review-security"
$scanWrapperCandidates = @((Join-Path $PSScriptRoot "ScanSecretsWrapper.ps1"),(Join-Path $PSScriptRoot "review\ScanSecretsWrapper.ps1"),(Join-Path $harnessRoot "review\ScanSecretsWrapper.ps1"),"tools\agent\review\ScanSecretsWrapper.ps1",(Join-Path (Join-Path $harnessRoot "scripts") "review\ScanSecretsWrapper.ps1"),"library\harness\review\ScanSecretsWrapper.ps1")
foreach ($c in $scanWrapperCandidates) { if (Test-Path -LiteralPath $c) { . $c; break } }
if (Get-Command Invoke-ScanSecretsCheck -ErrorAction SilentlyContinue) { Invoke-ScanSecretsCheck -ProjectDir $ProjectDir -Result $result }
$checksRootCandidates = @((Join-Path $PSScriptRoot "checks"),(Join-Path $PSScriptRoot "review\checks"),(Join-Path $harnessRoot "review\checks"),"tools\agent\review\checks",(Join-Path (Join-Path $harnessRoot "scripts") "review\checks"),"library\harness\review\checks","scripts\review\checks")
$checksRoot=$null; foreach ($c in $checksRootCandidates) { if (Test-Path -LiteralPath $c) { $checksRoot=$c; break } }
if ($checksRoot -and (Test-Path -LiteralPath $checksRoot)) {
    $files = @(Get-ChildItem -LiteralPath $checksRoot -Filter "*.ps1" -ErrorAction SilentlyContinue | Sort-Object Name)
    foreach ($f in $files) { . $f.FullName }
}
Write-Host "" ; Write-Host "[info] Tier2 candidate scan (Flask/Express + SQL/log patterns)" -ForegroundColor Cyan
if (Get-Command Invoke-A02WeakHashCheck -ErrorAction SilentlyContinue) { Invoke-A02WeakHashCheck -Result $result }
if (Get-Command Invoke-A05DebugCorsCheck -ErrorAction SilentlyContinue) { Invoke-A05DebugCorsCheck -Result $result }
if (Get-Command Invoke-A06DependencyAuditCheck -ErrorAction SilentlyContinue) { Invoke-A06DependencyAuditCheck -Result $result -Fast:$Fast }
if (Get-Command Invoke-A06LicenseAuditCheck -ErrorAction SilentlyContinue) { Invoke-A06LicenseAuditCheck -Result $result -Fast:$Fast -LicensePolicyPath $LicensePolicyPath }
if (Get-Command Invoke-A06SbomGenerateCheck -ErrorAction SilentlyContinue) { Invoke-A06SbomGenerateCheck -Result $result -Fast:$Fast -GenerateSbom:$GenerateSbom -SbomOut $SbomOut }
if (Get-Command Invoke-A03SqlInjectionCheck -ErrorAction SilentlyContinue) { Invoke-A03SqlInjectionCheck -Result $result }
if (Get-Command Invoke-A01AuthMissingCheck -ErrorAction SilentlyContinue) { Invoke-A01AuthMissingCheck -Result $result }
if (Get-Command Invoke-A09SensitiveLogCheck -ErrorAction SilentlyContinue) { Invoke-A09SensitiveLogCheck -Result $result }
$outPath = Join-Path (Get-Location) "docs\.review-security.json"
Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
Write-ReviewSummary -Result $result -FailOn $FailOn
Set-Location -LiteralPath $origLoc
$code = Get-ExitCode -Result $result -FailOn $FailOn
exit $code
