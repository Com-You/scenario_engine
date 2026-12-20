# Acceptance Plugin (acceptance-criteria-template 連携)
# 受け入れスイートの実行プラグイン。存在時のみ実行し、なければ SKIP（既定off・明示opt-in）。
# UTF-8 BOM required for PS5.1 compatibility

# 1. Policy gate (mutation.ps1 と同型。直dot-source用の二重防御)
$accPolicyOff = $false
$accPolicyDefer = $false
if ($script:policyEnabled -and ($script:PluginPolicies -is [hashtable]) -and $script:PluginPolicies.ContainsKey("acceptance")) {
    $accPolicy = [string]$script:PluginPolicies["acceptance"]
    if ($accPolicy -eq "off") {
        $accPolicyOff = $true
    } elseif ($accPolicy -eq "release" -and $Phase -ne "release") {
        $accPolicyDefer = $true
    }
}
if ($accPolicyOff) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:acceptance" "policy:off"
    return
}
if ($accPolicyDefer) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:acceptance" "policy:release"
    return
}

# 2. npm: test:acceptance スクリプト定義時のみ実行 (なければ次へ)
$accExecuted = $false
if (Test-Path -LiteralPath (Join-Path (Get-Location) "package.json")) {
    if (Test-CommandExists "npm") {
        $pkg = Get-Content "package.json" -Raw -ErrorAction SilentlyContinue | ConvertFrom-Json -ErrorAction SilentlyContinue
        if ($pkg -ne $null -and $pkg.scripts -ne $null -and ($pkg.scripts.PSObject.Properties.Name -contains "test:acceptance")) {
            Invoke-Step "npm run test:acceptance" { npm run test:acceptance }
            $accExecuted = $true
        }
    }
}

# 3. pytest: acceptance シグナル(マーカー宣言 or mark.acceptance 使用)がある場合のみ実行
# (pyproject.toml の存在だけでは実行しない。033 のような通常単体のみの構成を誤爆させない)
if (-not $accExecuted) {
    $accSignal = $false
    foreach ($cfg in @("pytest.ini", ".pytest.ini", "setup.cfg", "tox.ini", "pyproject.toml")) {
        if (Test-Path -LiteralPath $cfg) {
            $accRaw = Get-Content -LiteralPath $cfg -Raw -ErrorAction SilentlyContinue
            if ($accRaw -and ($accRaw -match '(?i)acceptance')) { $accSignal = $true; break }
        }
    }
    if (-not $accSignal) {
        $accTestFiles = @(Get-ChildItem -Filter "test*.py" -File -ErrorAction SilentlyContinue) + @(Get-ChildItem -Filter "*_test.py" -File -ErrorAction SilentlyContinue)
        foreach ($td in @("tests", "test")) {
            if (Test-Path -LiteralPath $td) { $accTestFiles += @(Get-ChildItem -LiteralPath $td -Filter "*.py" -File -ErrorAction SilentlyContinue) }
        }
        foreach ($tf in @($accTestFiles | Select-Object -First 50)) {
            $accTraw = Get-Content -LiteralPath $tf.FullName -Raw -ErrorAction SilentlyContinue
            if ($accTraw -and ($accTraw -match 'mark\.acceptance')) { $accSignal = $true; break }
        }
    }
    if ($accSignal) {
        # ランナー解決は verify 本体の Python 判定と同型 (.venv > uv > 素の pytest)
        $accHasVenv = (Test-Path (Join-Path ".venv" "Scripts")) -or (Test-Path (Join-Path ".venv" "bin"))
        $accUseUv = (Test-Path "uv.lock") -and (Test-CommandExists "uv")
        if ($accHasVenv) {
            $accPytest = Get-PyVenvCommandPath "pytest"
            if ($accPytest) {
                Invoke-Step "pytest -m acceptance" { & $accPytest -m acceptance }
                $accExecuted = $true
            }
        } elseif ($accUseUv -and (Test-PyToolDeclared "pytest")) {
            Invoke-Step "pytest -m acceptance" { uv run pytest -m acceptance }
            $accExecuted = $true
        } elseif (Test-CommandExists "pytest") {
            Invoke-Step "pytest -m acceptance" { pytest -m acceptance }
            $accExecuted = $true
        }
    }
}

# 3.5 .agent-setup/config.json の acceptanceCommand (任意フォールバック)
if (-not $accExecuted) {
    $accCfgPath = Join-Path (Join-Path (Get-Location).Path ".agent-setup") "config.json"
    if (Test-Path -LiteralPath $accCfgPath) {
        $accCfg = $null
        try {
            $accCfg = ([IO.File]::ReadAllText($accCfgPath, [Text.Encoding]::UTF8) | ConvertFrom-Json)
        } catch { $accCfg = $null }
        $accCmd = ""
        if ($null -ne $accCfg) {
            if ($accCfg.PSObject.Properties["verification"] -and $null -ne $accCfg.verification -and $accCfg.verification.PSObject.Properties["acceptanceCommand"] -and $accCfg.verification.acceptanceCommand) {
                $accCmd = [string]$accCfg.verification.acceptanceCommand
            } elseif ($accCfg.PSObject.Properties["acceptanceCommand"] -and $accCfg.acceptanceCommand) {
                $accCmd = [string]$accCfg.acceptanceCommand
            }
        }
        if (-not [string]::IsNullOrWhiteSpace($accCmd)) {
            if ($accCmd -match '[;&|`><\r\n]' -or $accCmd.Contains('$(') -or $accCmd -match '(?i)(?:^|\s)(?:iex|Invoke-Expression)(?:\s|$)') {
                Write-Host ("[NG] acceptanceCommand に許可されないメタ文字が含まれています: {0}" -f $accCmd) -ForegroundColor Red
                Invoke-Step "acceptanceCommand-rejected" { cmd /c "exit 1" }
                $accExecuted = $true
            } else {
                $accToks = @($accCmd.Trim() -split '\s+')
                $accExe = $accToks[0]
                [string[]]$accRest = @()
                for ($ai = 1; $ai -lt $accToks.Count; $ai++) {
                    $accRest += [string]$accToks[$ai]
                }
                if ($accRest.Count -gt 0) {
                    Invoke-Step ("acceptanceCommand ({0})" -f $accExe) { & $accExe @accRest }
                } else {
                    Invoke-Step ("acceptanceCommand ({0})" -f $accExe) { & $accExe }
                }
                $accExecuted = $true
            }
        }
    }
}

# 4. 未定義 (Go/.NET 等の未対応言語を含む) は SKIP で沈黙
if (-not $accExecuted) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:acceptance" "受け入れスイート未定義"
    return
}
