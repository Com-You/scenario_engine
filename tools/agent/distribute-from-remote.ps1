<#
.SYNOPSIS
  distribute-from-remote.ps1 - ライブラリリポジトリを一時クローンして配布・更新する
.DESCRIPTION
  .agent-setup/config.json (spec docs/spec/dual-repo-config.md §2) の agentLibrary/distribution
  を読み、リモートライブラリの一時クローンから init-project/compare-distribution を実行する。
  優先順位: CLI > 設定ファイル > 既定値。PS5.1 準拠(??・三項演算子なし)。
  どの認証経路を使ったかログ出力する(透明性)。一時クローンは try/finally で削除する。
.EXAMPLE
  powershell -File tools/agent/distribute-from-remote.ps1 -Destination C:\proj -Mode init
  powershell -File tools/agent/distribute-from-remote.ps1 -Destination C:\proj -Mode update -Branch main
  powershell -File tools/agent/distribute-from-remote.ps1 -Destination C:\proj -Mode update -NoCleanup -ResultFile C:\tmp\upd.json
#> 
param(
    [Parameter(Mandatory = $true)]
    [string]$Destination,
    [string]$RepoUrl = "",
    [string]$Branch = "",
    [string]$Mode = "init",
    [string]$Industry = "",
    [string[]]$Tools = @(),
    [string[]]$OptionalCategories = @(),
    [string[]]$SkillTargets = @(),
    [string]$ConfigPath = "",
    [string]$ResultFile = "",
    [switch]$Force,
    [switch]$NoCleanup
)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
# 正本は library/harness。配布先では tools/agent。どちらでも動くよう
# reader は「スクリプトの祖父ディレクトリ/tools/agent/」で解決する。
$scriptRootParent = Split-Path -Parent (Split-Path -Parent $here)
$readerCandidates = @(
    (Join-Path $here "read-agent-setup-config.ps1"),
    (Join-Path $scriptRootParent (Join-Path "tools" (Join-Path "agent" "read-agent-setup-config.ps1")))
)

# --- 共通モジュール読み込み ---
$commonCandidates = @(
    (Join-Path $here "lib\Common.psm1"),
    (Join-Path $here "..\..\library\harness\lib\Common.psm1"),
    (Join-Path $scriptRootParent "library\harness\lib\Common.psm1")
)
foreach ($c in $commonCandidates) {
    if ($c -and (Test-Path -LiteralPath $c)) {
        Import-Module (Resolve-Path -LiteralPath $c).Path -Force
        break
    }
}
$script:PwshExe = if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { Get-PwshExecutable } else { if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" } }


# --- 設定読取り (001 検証子を再利用) ---
$cfg = $null
$cfgPath = $ConfigPath
if (-not $cfgPath) { $cfgPath = Join-Path $Destination (Join-Path '.agent-setup' 'config.json') }
$reader = ""
foreach ($cand in $readerCandidates) {
    if (Test-Path -LiteralPath $cand) { $reader = $cand; break }
}
if ((Test-Path -LiteralPath $cfgPath) -and (Test-Path -LiteralPath $reader)) {
    $cfgOut = & $script:PwshExe -NoProfile -File $reader -ConfigPath $cfgPath | Out-String
    if ($LASTEXITCODE -eq 0) {
        $cfg = ($cfgOut.Trim() | ConvertFrom-Json)
    } else {
        Write-Warning ("設定ファイルが不正のため無視する: {0}" -f $cfgPath)
    }
}
function Get-CfgVal([string]$Section, [string]$Key, $Default) {
    if ($cfg -and $cfg.PSObject -and ($cfg.PSObject.Properties.Name -contains $Section)) {
        $sec = $cfg.$Section
        if ($sec.PSObject -and ($sec.PSObject.Properties.Name -contains $Key)) { return $sec.$Key }
    }
    return $Default
}

if (-not $RepoUrl) { $RepoUrl = [string](Get-CfgVal 'agentLibrary' 'repoUrl' '') }
if (-not $RepoUrl) { Write-Host "[NG] RepoUrl が無い。-RepoUrl 指定か設定ファイルの agentLibrary.repoUrl が必要" -ForegroundColor Red; exit 2 }
if (-not $Branch) { $Branch = [string](Get-CfgVal 'agentLibrary' 'branch' 'main') }
if (-not $PSBoundParameters.ContainsKey('Industry')) { $Industry = [string](Get-CfgVal 'distribution' 'industry' '') }
if (-not $PSBoundParameters.ContainsKey('Tools')) {
    $t = Get-CfgVal 'distribution' 'tools' $null
    if ($t) { $Tools = @($t) }
}
if (-not $PSBoundParameters.ContainsKey('OptionalCategories')) {
    $o = Get-CfgVal 'distribution' 'optionalCategories' $null
    if ($o) { $OptionalCategories = @($o) }
}
if (-not $PSBoundParameters.ContainsKey('SkillTargets')) {
    $s = Get-CfgVal 'distribution' 'skillTargets' $null
    if ($s) { $SkillTargets = @($s) }
}
if (-not $PSBoundParameters.ContainsKey('Mode')) {
    $m = Get-CfgVal 'distribution' 'defaultMode' 'init'
    if ($m) { $Mode = [string]$m }
}
if (($Mode -ne 'init') -and ($Mode -ne 'update')) { Write-Host "[NG] Mode は init/update のみ: $Mode" -ForegroundColor Red; exit 2 }

# --- 認証URL構築 (HTTPS のみ注入。SSH はホスト前提) ---
$tokenEnv = [string](Get-CfgVal 'agentLibrary' 'githubTokenEnv' '')
$token = if ($tokenEnv) { Get-EnvValue $tokenEnv } else { "" }
$cloneUrl = $RepoUrl
$authHow = "none"
if (($RepoUrl -like 'https://*') -and $token) {
    $cloneUrl = $RepoUrl -replace '^https://', ('https://' + $token + '@')
    $authHow = "token"
} elseif (($RepoUrl -like 'https://*') -and $tokenEnv) {
    $authHow = "host"
} elseif ($RepoUrl -notlike 'https://*') {
    $authHow = "host-ssh"
}
Write-Output ("auth: {0} (repo={1} branch={2})" -f $authHow, $RepoUrl, $Branch)

# --- 一時クローン ---
$tmpRoot = Join-Path ([IO.Path]::GetTempPath()) ("agsetup-dist-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
try {
    New-Item -ItemType Directory -Path $tmpRoot -Force | Out-Null
    & git clone --depth 1 --branch $Branch $cloneUrl $tmpRoot
    if ($LASTEXITCODE -ne 0) { throw "git clone 失敗: $RepoUrl ($Branch)" }
    $initScript = Join-Path $tmpRoot (Join-Path "tools" (Join-Path "agent" "init-project.ps1"))
    if (-not (Test-Path -LiteralPath $initScript)) { throw "init-project.ps1 が無い: $tmpRoot" }
    if ($Mode -eq 'init') {
        $ia = @('-Destination', $Destination)
        if ($Industry) { $ia += @('-Industry', $Industry) }
        if ($Tools.Count -gt 0) { $ia += @('-Tools', ($Tools -join ',')) }
        if ($OptionalCategories.Count -gt 0) { $ia += @('-OptionalCategories', ($OptionalCategories -join ',')) }
        if ($SkillTargets.Count -gt 0) { $ia += @('-SkillTargets', ($SkillTargets -join ',')) }
        if ($Force) { $ia += '-Force' }
        & $script:PwshExe -NoProfile -File $initScript @ia
        exit $LASTEXITCODE
    } else {
        $cmpScript = Join-Path $tmpRoot (Join-Path "library" (Join-Path "harness" "compare-distribution.ps1"))
        if (-not (Test-Path -LiteralPath $cmpScript)) { throw "compare-distribution.ps1 が無い: $tmpRoot" }
        $ca = @('-Destination', $Destination, '-LibraryRoot', $tmpRoot)
        if ($Industry) { $ca += @('-Industry', $Industry) }
        if ($Tools.Count -gt 0) { $ca += @('-Tools', ($Tools -join ',')) }
        if ($OptionalCategories.Count -gt 0) { $ca += @('-OptionalCategories', ($OptionalCategories -join ',')) }
        if ($SkillTargets.Count -gt 0) { $ca += @('-SkillTargets', ($SkillTargets -join ',')) }
        # 対話アップデート用: 候補一覧を機械可読で残す。-NoCleanup 併用時は clone を残し、
        # エージェントが選択後に apply-distribution.ps1 で適用・後片付けする。
        if ($ResultFile) { $ca += @('-ResultFile', $ResultFile) }
        & $script:PwshExe -NoProfile -File $cmpScript @ca
        $cmpCode = $LASTEXITCODE
        if ($NoCleanup) { Write-Output ("clone-kept: {0}" -f $tmpRoot) }
        exit $cmpCode
    }
} finally {
    if (-not $NoCleanup -and (Test-Path -LiteralPath $tmpRoot)) {
        Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
