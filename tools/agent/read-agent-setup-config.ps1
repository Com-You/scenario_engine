<#
.SYNOPSIS
  read-agent-setup-config.ps1 - .agent-setup/config.json の読取り・正規化検証
.DESCRIPTION
  dual-repo-config spec §2 の5セクション構成（verification 任意含む）を読み取り、正規化 JSON を出力する。
  トークン実値フィールド(旧 githubToken)を検出したら移行メッセージで拒否する。
  002/003/004 の共通読取り正本。PS5.1 準拠(??・三項演算子なし)。
.EXIT
  0=正常 / 1=不正(実値検出・パース失敗) / 2=設定なし
.EXAMPLE
  powershell -File tools/agent/read-agent-setup-config.ps1 -ConfigPath C:\proj\.agent-setup\config.json
#>
param(
    [string]$ConfigPath = "",
    [string]$Destination = ""
)
$ErrorActionPreference = "Stop"

if (-not $ConfigPath -and $Destination) {
    $ConfigPath = Join-Path $Destination (Join-Path '.agent-setup' 'config.json')
}
if (-not $ConfigPath -or -not (Test-Path -LiteralPath $ConfigPath)) {
    Write-Output "[NG] no-config: .agent-setup/config.json が無い"
    exit 2
}
try {
    $cfg = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
} catch {
    Write-Output ("[NG] parse-failed: {0}" -f $_)
    exit 1
}
$raw = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8
if ($raw -match '"githubToken"\s*:') {
    Write-Output "[NG] real-value-token: githubToken 実値は廃止。githubTokenEnv（環境変数名）へ移行すること"
    exit 1
}
$out = [ordered]@{}
foreach ($sec in @('agentLibrary', 'projectRepo', 'distribution', 'docker', 'verification')) {
    if ($cfg.PSObject -and ($cfg.PSObject.Properties.Name -contains $sec)) {
        $out[$sec] = $cfg.$sec
    }
}
if (-not $out.Contains('agentLibrary') -and -not $out.Contains('projectRepo')) {
    Write-Output "[NG] no-sections: agentLibrary / projectRepo が無い"
    exit 1
}
Write-Output ($out | ConvertTo-Json -Depth 6 -Compress)
exit 0
