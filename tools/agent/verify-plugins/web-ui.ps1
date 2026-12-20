# Web UI Plugin (HTML inline script syntax + optional UI smoke)
# 既定 off（明示 opt-in 必須: -SetPlugin web-ui=on または docs/verify-policies.json）。
# UTF-8 BOM required for PS5.1 compatibility. Standalone (no Common.psm1 import).

# 1. Policy gate (strict opt-in: default off)
$wuiEnabled = $false
$wuiSkipReason = "policy:off (明示 on 必須)"
if ($script:policyEnabled -and ($script:PluginPolicies -is [hashtable]) -and $script:PluginPolicies.ContainsKey("web-ui")) {
    $wuiPol = [string]$script:PluginPolicies["web-ui"]
    if ($wuiPol -eq "on") {
        $wuiEnabled = $true
    } elseif ($wuiPol -eq "release") {
        if ($Phase -eq "release") {
            $wuiEnabled = $true
        } else {
            $wuiSkipReason = "policy:release"
        }
    }
}
if (-not $wuiEnabled) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:web-ui" $wuiSkipReason
    return
}

# 2. Discover HTML files (exclude vendor/build/maps/bench)
$wuiRoot = (Get-Location).Path
$htmlFiles = @(Get-ChildItem -LiteralPath $wuiRoot -Recurse -Filter "*.html" -File -ErrorAction SilentlyContinue | Where-Object {
    $rel = $_.FullName.Substring($wuiRoot.Length).TrimStart('\', '/') -replace '\\', '/'
    ($rel -notmatch '(^|/)(node_modules|target|dist|build|\.venv|venv|\.git|\.loop-worktrees|\.kilo-worktrees|\.swarm-worktrees|docs/maps|bench/results)(/|$)')
})

if ($htmlFiles.Count -eq 0) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:web-ui" "HTMLファイルなし"
    return
}

# 3. Inline <script> syntax check via node --check
$hasNode = Test-CommandExists "node"
if (-not $hasNode) {
    Invoke-Skipped "web-ui:inline-js" "node が PATH にないため JS 構文検査を省略"
} else {
    $jsErrors = New-Object System.Collections.Generic.List[string]
    $checkedScripts = 0
    $tmpJs = Join-Path ([IO.Path]::GetTempPath()) ("verify-webui-" + [guid]::NewGuid().ToString("N") + ".js")
    try {
        foreach ($hf in $htmlFiles) {
            $rawHtml = [IO.File]::ReadAllText($hf.FullName, [Text.Encoding]::UTF8)
            $relHtml = $hf.FullName.Substring($wuiRoot.Length).TrimStart('\', '/') -replace '\\', '/'
            $matches = [regex]::Matches($rawHtml, '(?is)<script\b([^>]*)>(.*?)</script>')
            $idx = 0
            foreach ($m in $matches) {
                $attrs = $m.Groups[1].Value
                $body = $m.Groups[2].Value
                if ($attrs -match '(?i)\bsrc\s*=') { continue }
                if ($attrs -match '(?i)\btype\s*=\s*["'']([^"'']+)["'']') {
                    $tp = $Matches[1].Trim().ToLowerInvariant()
                    if ($tp -notin @("text/javascript", "application/javascript", "module")) { continue }
                }
                if ([string]::IsNullOrWhiteSpace($body)) { continue }
                $idx++
                $checkedScripts++
                [IO.File]::WriteAllText($tmpJs, $body, (New-Object System.Text.UTF8Encoding($false)))
                $chkOut = & node --check $tmpJs 2>&1 | Out-String
                if ($LASTEXITCODE -ne 0) {
                    $firstLine = (($chkOut.Trim() -split "`r?`n") | Select-Object -First 3) -join " | "
                    $jsErrors.Add(("{0}#script{1}: {2}" -f $relHtml, $idx, $firstLine)) | Out-Null
                }
            }
        }
    } finally {
        if (Test-Path -LiteralPath $tmpJs) {
            Remove-Item -LiteralPath $tmpJs -Force -ErrorAction SilentlyContinue
        }
    }

    if ($checkedScripts -eq 0) {
        Invoke-Skipped "web-ui:inline-js" "インライン<script>なし"
    } elseif ($jsErrors.Count -eq 0) {
        Invoke-Step ("web-ui:inline-js ({0} scripts)" -f $checkedScripts) { $global:LASTEXITCODE = 0 }
    } else {
        $errSummary = ($jsErrors | Select-Object -First 5) -join " ; "
        Write-Host ("[NG] web-ui inline JS syntax error: {0}" -f $errSummary) -ForegroundColor Red
        Invoke-Step ("web-ui:inline-js ({0} errors)" -f $jsErrors.Count) { cmd /c "exit 1" }
    }
}

# 4. Optional UI smoke command from .agent-setup/config.json (verification.uiSmokeCommand)
$cfgPath = Join-Path (Join-Path $wuiRoot ".agent-setup") "config.json"
if (Test-Path -LiteralPath $cfgPath) {
    $cfgObj = $null
    try {
        $cfgObj = ([IO.File]::ReadAllText($cfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json)
    } catch { $cfgObj = $null }
    $smokeCmd = ""
    if ($null -ne $cfgObj -and $cfgObj.PSObject.Properties["verification"] -and $null -ne $cfgObj.verification) {
        if ($cfgObj.verification.PSObject.Properties["uiSmokeCommand"] -and $cfgObj.verification.uiSmokeCommand) {
            $smokeCmd = [string]$cfgObj.verification.uiSmokeCommand
        }
    }
    if (-not [string]::IsNullOrWhiteSpace($smokeCmd)) {
        if ($smokeCmd -match '[;&|`><\r\n]' -or $smokeCmd.Contains('$(') -or $smokeCmd -match '(?i)(?:^|\s)(?:iex|Invoke-Expression)(?:\s|$)') {
            Write-Host ("[NG] uiSmokeCommand に許可されないメタ文字が含まれています: {0}" -f $smokeCmd) -ForegroundColor Red
            Invoke-Step "web-ui:smoke-command-rejected" { cmd /c "exit 1" }
        } else {
            $toks = @($smokeCmd.Trim() -split '\s+')
            $exe = $toks[0]
            [string[]]$rest = @()
            for ($wi = 1; $wi -lt $toks.Count; $wi++) {
                $rest += [string]$toks[$wi]
            }
            if ($rest.Count -gt 0) {
                Invoke-Step ("web-ui:smoke ({0})" -f $exe) { & $exe @rest }
            } else {
                Invoke-Step ("web-ui:smoke ({0})" -f $exe) { & $exe }
            }
        }
    }
}
