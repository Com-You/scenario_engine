<#
.SYNOPSIS
  check-reflux-auth.ps1 — 簡易還流の push 権限を事前検証する
.DESCRIPTION
  トークン実値を表示せずに次を確認する:
  - 環境変数 (pushTokenEnv > githubTokenEnv) の有無
  - GitHub API での対象リポジトリへの push 権限 (permissions.push)
  終了コード: 0=push可 / 1=権限不足・到達不可 / 2=設定不備
.EXAMPLE
  powershell -File tools/agent/check-reflux-auth.ps1 -Repo Com-You/agent-setup-library
  powershell -File tools/agent/check-reflux-auth.ps1 -Repo Com-You/agent-setup-library -TokenEnv MY_TOKEN
#>
param(
    [string]$Repo = "",
    [string]$TokenEnv = "",
    [string]$ConfigPath = ""
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

function Exit-R([string]$Msg, [int]$Code) {
    Write-Host $Msg
    exit $Code
}
function Normalize-RepoSlug([string]$Url) {
    $m = [regex]::Match($Url, 'github\.com[:/]([^/]+/[^/]+?)(\.git)?$')
    if ($m.Success) { return $m.Groups[1].Value } else { return "" }
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition

# --- 共通モジュール読み込み ---
$commonCandidates = @(
    (Join-Path $here "lib\Common.psm1"),
    (Join-Path $here "..\..\library\harness\lib\Common.psm1"),
    (Join-Path (Split-Path -Parent (Split-Path -Parent $here)) "library\harness\lib\Common.psm1")
)
foreach ($c in $commonCandidates) {
    if ($c -and (Test-Path -LiteralPath $c)) {
        Import-Module (Resolve-Path -LiteralPath $c).Path -Force
        break
    }
}
$script:PwshExe = if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { Get-PwshExecutable } else { if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" } }
$cfgPath = $ConfigPath
if (-not $cfgPath) { $cfgPath = Join-Path (Get-Location).Path (Join-Path '.agent-setup' 'config.json') }
$reader = Join-Path $here 'read-agent-setup-config.ps1'
if (-not (Test-Path -LiteralPath $reader)) {
    $alt = Join-Path (Split-Path -Parent (Split-Path -Parent $here)) (Join-Path 'library' (Join-Path 'harness' 'read-agent-setup-config.ps1'))
    if (Test-Path -LiteralPath $alt) { $reader = $alt } else { $reader = "" }
}
$cfg = $null
if ((Test-Path -LiteralPath $cfgPath) -and $reader) {
    $cfgOut = & $script:PwshExe -NoProfile -File $reader -ConfigPath $cfgPath | Out-String
    if ($LASTEXITCODE -eq 0) { $cfg = ($cfgOut.Trim() | ConvertFrom-Json) }
}

$slug = $Repo
if (-not $slug -and $cfg -and $cfg.PSObject -and ($cfg.PSObject.Properties.Name -contains 'agentLibrary')) {
    $al = $cfg.agentLibrary
    if ($al.PSObject -and ($al.PSObject.Properties.Name -contains 'repoUrl') -and $al.repoUrl) {
        $slug = Normalize-RepoSlug ([string]$al.repoUrl)
    }
}
if (-not $slug) { $slug = Normalize-RepoSlug $Repo }
if (-not $slug) { Exit-R "[NG] Repo 不明 (-Repo owner/repo か設定の agentLibrary.repoUrl)" 2 }

$envName = $TokenEnv
if (-not $envName -and $cfg -and $cfg.PSObject -and ($cfg.PSObject.Properties.Name -contains 'agentLibrary')) {
    $al = $cfg.agentLibrary
    if ($al.PSObject -and ($al.PSObject.Properties.Name -contains 'pushTokenEnv') -and $al.pushTokenEnv) {
        $envName = [string]$al.pushTokenEnv
    } elseif ($al.PSObject -and ($al.PSObject.Properties.Name -contains 'githubTokenEnv') -and $al.githubTokenEnv) {
        $envName = [string]$al.githubTokenEnv
    }
}
if (-not $envName) { Exit-R "[NG] TokenEnv 不明 (-TokenEnv か設定の agentLibrary.pushTokenEnv)" 2 }
$token = ""
if ($envName) { $token = Get-EnvValue $envName }
if (-not $token) {
    # host認証フォールバック: gh ログイン済みなら gh 経由で push 権限を確認する。
    # push-import-branch.ps1 もトークン不在時は host認証へ倒すため、判定と実動作を一致させる。
    $gh = Get-Command gh -ErrorAction SilentlyContinue
    if ($gh) {
        & gh auth status 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            $permOut = & gh api ("repos/" + $slug) --jq ".permissions.push" 2>$null | Out-String
            if ($LASTEXITCODE -eq 0 -and $permOut.Trim() -eq "true") {
                Write-Host ("repo: {0} (auth: host)" -f $slug)
                Write-Host "permissions: push=True (gh)"
                Exit-R "[OK] push可" 0
            }
        }
    }
    if (-not $envName) { Exit-R "[NG] TokenEnv 不明 (-TokenEnv か設定の agentLibrary.pushTokenEnv)。トークン方式または gh ログインのいずれかが必要" 2 }
    Exit-R ("[NG] 環境変数 {0} が未設定。トークン方式または gh ログインのいずれかが必要" -f $envName) 2
}

try {
    $res = Invoke-RestMethod -Uri ("https://api.github.com/repos/" + $slug) -Headers @{ Authorization = ("Bearer " + $token); 'User-Agent' = 'agent-setup' } -TimeoutSec 30
} catch {
    $msg = $_.Exception.Message
    if ($msg -match '401|403|404') { Exit-R ("[NG] API 拒否 ({0})。トークンの権限・対象リポジトリを確認" -f $msg) 1 }
    Exit-R ("[NG] API 到達不可: {0}" -f $msg) 1
}
$canPush = $false
$canAdmin = $false
if ($res.PSObject -and ($res.PSObject.Properties.Name -contains 'permissions')) {
    if ($res.permissions.PSObject.Properties.Name -contains 'push') { $canPush = [bool]$res.permissions.push }
    if ($res.permissions.PSObject.Properties.Name -contains 'admin') { $canAdmin = [bool]$res.permissions.admin }
}
Write-Host ("repo: {0} (auth: {1})" -f $slug, $envName)
Write-Host ("permissions: push={0} admin={1}" -f $canPush, $canAdmin)
if ($canPush) { Exit-R "[OK] push可" 0 } else { Exit-R "[NG] push権限なし。Write 権のトークンを設定すること" 1 }
