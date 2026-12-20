# Eval Plugin (評価駆動開発: run-eval.py / 外部 evalCommand の verify 統合)
# 既定 off（明示 opt-in 必須: -SetPlugin eval=on|release または docs/verify-policies.json）。
# UTF-8 BOM required for PS5.1 compatibility. Standalone (no Common.psm1 import).
# 実行順序: 1) ポリシーゲート 2) .agent-setup/config.json の verification.evalCommand /
# evalReleaseCommand（危険メタ文字は拒否）3) evals/eval-config.json の smoke/release を run-eval.py で実行。

# 1. Policy gate (strict opt-in: default off)
$evlEnabled = $false
$evlSkipReason = "policy 未指定（明示 on 必須）"
if ($script:policyEnabled -and ($script:PluginPolicies -is [hashtable]) -and $script:PluginPolicies.ContainsKey("eval")) {
    $evlPol = [string]$script:PluginPolicies["eval"]
    if ($evlPol -eq "on") {
        $evlEnabled = $true
    } elseif ($evlPol -eq "release") {
        if ($Phase -eq "release") {
            $evlEnabled = $true
        } else {
            $evlSkipReason = "policy:release"
        }
    } elseif ($evlPol -eq "off") {
        $evlSkipReason = "policy:off (明示 on 必須)"
    } else {
        $evlSkipReason = "policy:$evlPol"
    }
}
if (-not $evlEnabled) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:eval" $evlSkipReason
    return
}

$evlRoot = (Get-Location).Path

# python 解決: Ubuntu 等は python3 のみのことがあるため python 不在時は python3 へフォールバックする
$evlPyBin = "python"
if ((-not (Test-CommandExists "python")) -and (Test-CommandExists "python3")) { $evlPyBin = "python3" }

# 2. External command from .agent-setup/config.json (verification.evalCommand / evalReleaseCommand)
$evlCfgPath = Join-Path (Join-Path $evlRoot ".agent-setup") "config.json"
$evlCmd = ""
$evlReleaseCmd = ""
if (Test-Path -LiteralPath $evlCfgPath) {
    $evlCfgObj = $null
    try {
        $evlCfgObj = ([IO.File]::ReadAllText($evlCfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json)
    } catch { $evlCfgObj = $null }
    if ($null -ne $evlCfgObj -and $evlCfgObj.PSObject.Properties["verification"] -and $null -ne $evlCfgObj.verification) {
        if ($evlCfgObj.verification.PSObject.Properties["evalCommand"] -and $evlCfgObj.verification.evalCommand) {
            $evlCmd = [string]$evlCfgObj.verification.evalCommand
        }
        if ($evlCfgObj.verification.PSObject.Properties["evalReleaseCommand"] -and $evlCfgObj.verification.evalReleaseCommand) {
            $evlReleaseCmd = [string]$evlCfgObj.verification.evalReleaseCommand
        }
    }
}

$evlSelectedCmd = ""
if ($Phase -eq "release" -and -not [string]::IsNullOrWhiteSpace($evlReleaseCmd)) {
    $evlSelectedCmd = $evlReleaseCmd
} elseif (-not [string]::IsNullOrWhiteSpace($evlCmd)) {
    $evlSelectedCmd = $evlCmd
}

if (-not [string]::IsNullOrWhiteSpace($evlSelectedCmd)) {
    if ($evlSelectedCmd -match '[;&|`><\r\n]' -or $evlSelectedCmd.Contains('$(') -or $evlSelectedCmd -match '(?i)(?:^|\s)(?:iex|Invoke-Expression)(?:\s|$)') {
        Write-Host ("[NG] evalCommand に許可されないメタ文字が含まれています: {0}" -f $evlSelectedCmd) -ForegroundColor Red
        Invoke-Step "eval:command-rejected" { $global:LASTEXITCODE = 1 }
    } else {
        $evlToks = @($evlSelectedCmd.Trim() -split '\s+')
        $evlExe = $evlToks[0]
        if ($evlExe -ieq "python") { $evlExe = $evlPyBin }
        [string[]]$evlRest = @()
        for ($evi = 1; $evi -lt $evlToks.Count; $evi++) {
            $evlRest += [string]$evlToks[$evi]
        }
        if ($evlRest.Count -gt 0) {
            Invoke-Step ("eval:command ({0})" -f $evlExe) { & $evlExe @evlRest }
        } else {
            Invoke-Step ("eval:command ({0})" -f $evlExe) { & $evlExe }
        }
    }
    return
}

# 3. Fallback: evals/eval-config.json の smoke（on 時）/ release（release 時）を同梱 run-eval.py で実行
$evlEvalCfgPath = Join-Path (Join-Path $evlRoot "evals") "eval-config.json"
if (-not (Test-Path -LiteralPath $evlEvalCfgPath)) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:eval" "eval設定なし"
    return
}

$evlEvalCfg = $null
try {
    $evlEvalCfg = ([IO.File]::ReadAllText($evlEvalCfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json)
} catch { $evlEvalCfg = $null }
if ($null -eq $evlEvalCfg) {
    Write-Host "[NG] evals/eval-config.json が不正です" -ForegroundColor Red
    Invoke-Step "eval:config-rejected" { $global:LASTEXITCODE = 1 }
    return
}

$evlSectionName = if ($Phase -eq "release") { "release" } else { "smoke" }
$evlSection = $null
if ($evlEvalCfg.PSObject.Properties[$evlSectionName]) {
    $evlSection = $evlEvalCfg.$evlSectionName
}
if ($null -eq $evlSection) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:eval" "eval設定なし（$evlSectionName セクションなし）"
    return
}

# セクションが文字列の場合は evalCommand と同扱い（危険メタ文字チェック付きで分割実行）
if ($evlSection -is [string]) {
    $evlSectionCmd = [string]$evlSection
    if ($evlSectionCmd -match '[;&|`><\r\n]' -or $evlSectionCmd.Contains('$(') -or $evlSectionCmd -match '(?i)(?:^|\s)(?:iex|Invoke-Expression)(?:\s|$)') {
        Write-Host ("[NG] eval-config.json のコマンドに許可されないメタ文字が含まれています: {0}" -f $evlSectionCmd) -ForegroundColor Red
        Invoke-Step "eval:command-rejected" { $global:LASTEXITCODE = 1 }
        return
    }
    $evlToks2 = @($evlSectionCmd.Trim() -split '\s+')
    $evlExe2 = $evlToks2[0]
if ($evlExe2 -ieq "python") { $evlExe2 = $evlPyBin }
    [string[]]$evlRest2 = @()
    for ($evi2 = 1; $evi2 -lt $evlToks2.Count; $evi2++) {
        $evlRest2 += [string]$evlToks2[$evi2]
    }
    if ($evlRest2.Count -gt 0) {
        Invoke-Step ("eval:command ({0})" -f $evlExe2) { & $evlExe2 @evlRest2 }
    } else {
        Invoke-Step ("eval:command ({0})" -f $evlExe2) { & $evlExe2 }
    }
    return
}

$evlDataset = ""
if ($evlSection.PSObject.Properties["dataset"] -and $evlSection.dataset) {
    $evlDataset = [string]$evlSection.dataset
}
$evlAdapter = "cli"
if ($evlSection.PSObject.Properties["adapter"] -and $evlSection.adapter) {
    $evlAdapter = [string]$evlSection.adapter
}
$evlOutDir = ".agent-tmp/eval/$evlSectionName"
if ($evlSection.PSObject.Properties["outDir"] -and $evlSection.outDir) {
    $evlOutDir = [string]$evlSection.outDir
}
if ([string]::IsNullOrWhiteSpace($evlDataset) -or ($evlAdapter -eq "cli" -and -not ($evlSection.PSObject.Properties["command"] -and $evlSection.command)) -or ($evlAdapter -eq "http" -and -not ($evlSection.PSObject.Properties["url"] -and $evlSection.url))) {
    Write-Host "[NG] evals/eval-config.json の設定が不足しています（dataset と adapter 必須項目を確認）" -ForegroundColor Red
    Invoke-Step "eval:config-rejected" { $global:LASTEXITCODE = 1 }
    return
}

# ランナー解決: tools/agent/run-eval.py（配布先）-> プラグイン親フォルダの run-eval.py（library/harness）-> library/harness/run-eval.py
$evlRunnerCandidates = @()
$evlRunnerCandidates += Join-Path (Join-Path $evlRoot "tools") (Join-Path "agent" "run-eval.py")
if (-not [string]::IsNullOrWhiteSpace($PSScriptRoot)) {
    $evlRunnerCandidates += Join-Path (Split-Path -Parent $PSScriptRoot) "run-eval.py"
}
$evlRunnerCandidates += Join-Path (Join-Path $evlRoot "library") (Join-Path "harness" "run-eval.py")
$evlRunnerPy = ""
foreach ($evlCand in $evlRunnerCandidates) {
    if (Test-Path -LiteralPath $evlCand) { $evlRunnerPy = $evlCand; break }
}
if ([string]::IsNullOrWhiteSpace($evlRunnerPy)) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:eval" "run-eval.py が見つからない"
    return
}
if (-not (Test-CommandExists $evlPyBin)) {
    Invoke-Skipped "eval:run-eval" "python が PATH にない"
    return
}

[string[]]$evlRunnerArgs = @("--dataset", $evlDataset, "--adapter", $evlAdapter, "--out-dir", $evlOutDir)
if ($evlAdapter -eq "cli") {
    $evlRunnerArgs += @("--command", [string]$evlSection.command)
} elseif ($evlAdapter -eq "http") {
    $evlRunnerArgs += @("--url", [string]$evlSection.url)
    if ($evlSection.PSObject.Properties["responseField"] -and $evlSection.responseField) {
        $evlRunnerArgs += @("--response-field", [string]$evlSection.responseField)
    }
}
if ($evlSection.PSObject.Properties["timeoutSec"] -and $null -ne $evlSection.timeoutSec) {
    $evlRunnerArgs += @("--timeout-sec", [string]$evlSection.timeoutSec)
}
if ($evlSection.PSObject.Properties["trials"] -and $null -ne $evlSection.trials) {
    $evlRunnerArgs += @("--trials", [string]$evlSection.trials)
}
if ($evlSection.PSObject.Properties["minScore"] -and $null -ne $evlSection.minScore) {
    $evlRunnerArgs += @("--min-score", [string]$evlSection.minScore)
}
if ($evlSection.PSObject.Properties["compare"] -and $evlSection.compare) {
    $evlRunnerArgs += @("--compare", [string]$evlSection.compare)
}
if ($evlSection.PSObject.Properties["allowCriticalRegression"] -and $evlSection.allowCriticalRegression -eq $true) {
    $evlRunnerArgs += @("--allow-critical-regression")
}
if ($evlSection.PSObject.Properties["judgeAdapter"] -and $evlSection.judgeAdapter) {
    $evlRunnerArgs += @("--judge-adapter", [string]$evlSection.judgeAdapter)
}
if ($evlSection.PSObject.Properties["judgeCommand"] -and $evlSection.judgeCommand) {
    $evlRunnerArgs += @("--judge-command", [string]$evlSection.judgeCommand)
}
if ($evlSection.PSObject.Properties["judgeUrl"] -and $evlSection.judgeUrl) {
    $evlRunnerArgs += @("--judge-url", [string]$evlSection.judgeUrl)
}
if ($evlSection.PSObject.Properties["judgeRubric"] -and $evlSection.judgeRubric) {
    $evlRunnerArgs += @("--judge-rubric", [string]$evlSection.judgeRubric)
}
if ($evlSection.PSObject.Properties["judgeTimeoutSec"] -and $null -ne $evlSection.judgeTimeoutSec) {
    $evlRunnerArgs += @("--judge-timeout-sec", [string]$evlSection.judgeTimeoutSec)
}
if ($evlSection.PSObject.Properties["emitReflux"] -and $evlSection.emitReflux) {
    $evlRunnerArgs += @("--emit-reflux", [string]$evlSection.emitReflux)
}

Invoke-Step ("eval:run-eval ({0})" -f $evlSectionName) { & $evlPyBin $evlRunnerPy @evlRunnerArgs }
