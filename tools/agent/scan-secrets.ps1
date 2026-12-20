<#
.SYNOPSIS
   秘密情報スキャン(コミット前ゲート用)。ファイル名と内容の両面を検査する
.DESCRIPTION
   検出層:
     [HIGH]    確定度が高いパターン(秘密鍵ブロック / AWS・GitHub・Slack・Google・Anthropic 等のトークン形式 / .env 本体)
     [SUSPECT] 汎用的な代入形式(api_key= "..." 等)。誤検知がありうるため警告止まり(-Strict で NG 扱い)

   対象ファイル:
     既定      = git ステージ済み(pre-commit 用途)。ステージが空なら追跡ファイル全体
     -All     = git 追跡ファイル全体(CI 用途)
     -ProjectDir <dir> = 上記を <dir> 配下に限定(repo 相対で解決。既定動作: repo 直下指定時は全体)
     -IncludeUntracked = git 未追跡(無視除外を除く)も対象に加える。新規配布物の検査用
     git 非管理 = フォルダ走査(.git/node_modules/.venv 等を除外)
     内容走査の対象には拡張子 allowlist に加え Dockerfile*/.npmrc も含める(SEC-004)。
     鍵ファイル名(.pem/.key/.pkcs12/id_ecdsa 等)はファイル名で HIGH 検出する。
     -ConfigPath は追加のみ許可(SEC-004): 設定ファイルで既定パターンを
     弱める(削除・置換・envFileHandling の ignore 化)ことはできず、既定との和集合になる。

   秘密そのものは出力しない(ファイル:行 と検出理由のみ)。lockfile・*.example は除外。
   終了コード: 0=問題なし / 1=HIGH 検出(または -Strict で SUSPECT 検出) / 2=実行エラー

   注意: 本スクリプトは自己完結型(配布単体で動作)。loop-runner のチェックポイントガードと
   同系ロジックは library/harness/lib/Common.psm1(Get-SecretRiskFiles)にもあるため、
   パターン更新時は両方を同期すること。
.EXAMPLE
   powershell -File tools\agent\scan-secrets.ps1                 # pre-commit: ステージ済みのみ
   powershell -File tools\agent\scan-secrets.ps1 -All            # CI: 追跡ファイル全部
   powershell -File tools\agent\scan-secrets.ps1 -All -Strict    # SUSPECT も NG 扱い
   powershell -File tools\agent\scan-secrets.ps1 -ConfigPath custom-config.json
#>
param(
    [string]$ProjectDir = ".",
    [switch]$All,
    [switch]$Strict,
    [switch]$IncludeUntracked,
    [string[]]$Exclude = @(),
    [string]$ConfigPath = ""
)

# 設定読み込み
function Load-ScanSecretsConfig {
    param([string]$ConfigPath)
    $defaultConfig = @{
        highPatterns = @(
            @{ name = "private-key-block"; regex = '-----BEGIN (RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----' }
            @{ name = "aws-access-key";    regex = '\bAKIA[0-9A-Z]{16}\b' }
            @{ name = "github-token";      regex = '\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b' }
            @{ name = "openai-key";        regex = '\bsk-(?:proj-)?[A-Za-z0-9_\-]{20,}\b' }
            @{ name = "anthropic-key";     regex = '\bsk-ant-[A-Za-z0-9_\-]{20,}\b' }
            @{ name = "slack-token";       regex = '\bxox[baprs]-[A-Za-z0-9\-]{10,}\b' }
            @{ name = "google-api-key";    regex = '\bAIza[0-9A-Za-z_\-]{35}\b' }
            @{ name = "gitlab-pat";        regex = '\bglpat-[A-Za-z0-9_\-]{15,}\b' }
            @{ name = "npm-token";         regex = '\bnpm_[A-Za-z0-9]{36}\b' }
            @{ name = "jwt-token";         regex = '\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b' }
        )
        suspectPatterns = @(
            '(?i)\b(api[_-]?key|apikey|access[_-]?token|auth[_-]?token|_authtoken|secret|client[_-]?secret|passwd|password|token|private[_-]?key|credentials?)\b\s*[:=]\s*["''][^"'']{8,}["'']'
            '(?i)\b(api[_-]?key|apikey|access[_-]?token|auth[_-]?token|_authtoken|secret|client[_-]?secret|passwd|password|token|private[_-]?key|credentials?)\b\s*[:=]\s*[^\s#"''\]]{8,}'
        )
        secretFileExtensions = @(".pem", ".key", ".pfx", ".p12", ".pkcs12", ".jks", ".jceks", ".keystore", ".snk", ".der")
        secretFilePrefixes = @("id_rsa", "id_ed25519", "id_ecdsa", "id_dsa")
        secretFileNamePatterns = @("credential", "private-key", "private_key")
        excludePatterns = @("package-lock.json", "yarn.lock", "pnpm-lock.yaml", "*.min.js", "*.map")
        envFileHandling = "content-scan"
    }

    if ($ConfigPath -and (Test-Path -LiteralPath $ConfigPath)) {
        try {
            $json = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json
            # SEC-004: ConfigPath は追加のみ許可。既定パターンの削除・置換で
            # スキャンを弱めることはできない(既定との和集合にする)。
            foreach ($key in @("highPatterns", "suspectPatterns", "secretFileExtensions", "secretFilePrefixes", "secretFileNamePatterns", "excludePatterns")) {
                if (($json.PSObject.Properties.Name -contains $key) -and ($json.$key -is [array])) {
                    if ($key -eq "highPatterns") {
                        $seenHigh = @{}
                        $mergedHigh = @()
                        foreach ($hp in (@($defaultConfig[$key]) + @($json.$key))) {
                            $hk = "$($hp.regex)"
                            if ($hk -and -not $seenHigh.ContainsKey($hk)) {
                                $seenHigh[$hk] = $true
                                $mergedHigh += $hp
                            }
                        }
                        $defaultConfig[$key] = $mergedHigh
                    } else {
                        $defaultConfig[$key] = @((@($defaultConfig[$key]) + @($json.$key)) | Select-Object -Unique)
                    }
                }
            }
            # envFileHandling は弱体化のみ禁止(ignore への変更は無効。強化方向の filename-high のみ許可)
            if (($json.PSObject.Properties.Name -contains "envFileHandling") -and ("$($json.envFileHandling)" -eq "filename-high")) {
                $defaultConfig["envFileHandling"] = "filename-high"
            }
            # その他のキー(将来拡張)は従来どおり取り込む
            foreach ($key in $json.PSObject.Properties.Name) {
                if ($key -notin @("highPatterns", "suspectPatterns", "secretFileExtensions", "secretFilePrefixes", "secretFileNamePatterns", "excludePatterns", "envFileHandling")) {
                    if ($json.$key -is [array]) {
                        $defaultConfig[$key] = @($json.$key)
                    } else {
                        $defaultConfig[$key] = $json.$key
                    }
                }
            }
        } catch {
            Write-Host "[WARN] 設定ファイル読み込み失敗、デフォルトを使用: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
    return $defaultConfig
}

# インプロセス判定用エントリポイント
function Get-SecretScanResults {
    param(
        [string]$ProjectDir = ".",
        [switch]$All,
        [switch]$Strict,
        [switch]$IncludeUntracked,
        [string[]]$Exclude = @(),
        [string]$ConfigPath = ""
    )
    $ErrorActionPreference = "Continue"
    [Console]::OutputEncoding = [Text.Encoding]::UTF8

    if (-not (Test-Path -LiteralPath $ProjectDir)) {
        return @{ ExitCode = 2; Error = "ProjectDir が存在しません: $ProjectDir" }
    }
    $origLoc = Get-Location
    Set-Location -LiteralPath $ProjectDir

    # 設定読み込み
    $config = Load-ScanSecretsConfig -ConfigPath $ConfigPath
    $highPatterns = $config.highPatterns | ForEach-Object { @{ Name = $_.name; Re = $_.regex } }
    $suspectPatterns = $config.suspectPatterns
    $secretFileExtensions = $config.secretFileExtensions
    $secretFilePrefixes = $config.secretFilePrefixes
    $secretFileNamePatterns = $config.secretFileNamePatterns
    $excludePatterns = if ($Exclude.Count -gt 0) { $Exclude } else { $config.excludePatterns }
    $envFileHandling = $config.envFileHandling

    function Test-SecretFileName {
        param([string]$Name)
        # envFileHandling: "filename-high" | "content-scan" | "ignore"
        if ($Name -like ".env*") {
            if ($Name -like "*.example") { return $false }
            if ($envFileHandling -eq "filename-high") { return $true }
            if ($envFileHandling -eq "ignore") { return $false }
            # "content-scan" (default): 内容スキャンに委ねる
            return $false
        }
        foreach ($ext in $secretFileExtensions) { if ($Name -like "*$ext") { return $true } }
        foreach ($prefix in $secretFilePrefixes) { if ($Name -like "$prefix*") { return $true } }
        foreach ($pattern in $secretFileNamePatterns) { if ($Name -like "*$pattern*") { return $true } }
        return $false
    }

    function Test-Excluded {
        param([string]$RelPath, [string[]]$Patterns)
        foreach ($p in $Patterns) { if ($RelPath -like $p) { return $true } }
        return $false
    }

    function Resolve-ScanTarget {
        param([string]$Rel, [string]$RepoRoot)
        $n = (([string]$Rel -replace '\\','/').Trim()).TrimStart('/')
        if (-not $n) { return "" }
        $sep = [IO.Path]::DirectorySeparatorChar
        foreach ($base in @($RepoRoot, (Get-Location).Path)) {
            if (-not $base) { continue }
            $cand = Join-Path $base ($n -replace '/', $sep)
            if (Test-Path -LiteralPath $cand) {
                return (Get-Item -LiteralPath $cand).FullName
            }
        }
        return ""
    }

    function Get-TargetFiles {
        $inGit = $null
        try { $inGit = & git rev-parse --is-inside-work-tree 2>$null } catch { }
        if ($LASTEXITCODE -eq 0 -and "$inGit".Trim() -eq "true") {
            $repoRoot = ""
            try { $repoRoot = ((& git rev-parse --show-toplevel 2>$null | Select-Object -First 1) -replace '\\','/').Trim() } catch { }
            if (-not $repoRoot) { $repoRoot = ((Get-Location).Path -replace '\\','/') }
            $scopeDir = ((Get-Location).Path -replace '\\','/')
            $allPaths = @()
            if (-not $All) {
                $staged = @(& git -c core.quotepath=false diff --cached --name-only 2>$null | Where-Object { $_ })
                if ($staged.Count -gt 0) { $allPaths = @($staged) }
            }
            if ($allPaths.Count -eq 0) {
                $tracked = @(& git -c core.quotepath=false ls-files --full-name 2>$null | Where-Object { $_ })
                $allPaths = @($tracked)
            }
            if ($IncludeUntracked) {
                $untracked = @(& git -c core.quotepath=false ls-files --others --exclude-standard --full-name 2>$null | Where-Object { $_ })
                if ($untracked.Count -gt 0) { $allPaths = @($allPaths + $untracked) }
            }
            $kept = @()
            foreach ($p in $allPaths) {
                $full = Resolve-ScanTarget -Rel $p -RepoRoot $repoRoot
                if (-not $full) { continue }
                $fn = ($full -replace '\\','/')
                if ($fn -ine $scopeDir -and -not $fn.StartsWith($scopeDir + '/', [StringComparison]::OrdinalIgnoreCase)) { continue }
                $kept += $full
            }
            return @($kept)
        }
        return @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -notmatch '[/\\](\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|dist|build|\.next)([/\\]|$)' } |
            ForEach-Object { $_.FullName })
    }

    $targets = @(Get-TargetFiles)
    $hitsHigh = New-Object System.Collections.Generic.List[string]
    $hitsSuspect = New-Object System.Collections.Generic.List[string]
    $scanned = 0
    $cwdNorm = ((Get-Location).Path -replace '\\','/').TrimEnd('/')

    foreach ($full in $targets) {
        if (-not $full) { continue }
        $rel = $full
        $fn = ($full -replace '\\','/')
        if ($fn.StartsWith($cwdNorm + '/', [StringComparison]::OrdinalIgnoreCase)) {
            $rel = $fn.Substring($cwdNorm.Length).TrimStart('/')
        }
        if (Test-Excluded -RelPath $rel -Patterns $excludePatterns) { continue }

        $relNorm = ($rel -replace '\\','/')
        $relParts = @($relNorm -split '/' | Where-Object { $_ })
        $relName = if ($relParts.Count -gt 0) { $relParts[-1] } else { $rel }
        if (Test-SecretFileName -Name $relName) {
            $hitsHigh.Add("$rel : 秘密情報疑いのファイル名")
            continue
        }
        # Dockerfile*/.npmrc は拡張子 allowlist の外でも内容走査する(SEC-004)。
        # .npmrc はファイル名では HIGH にせず _authToken 等の内容で SUSPECT/HIGH 判定する。
        $isDockerOrNpmrc = ($relName -match '(?i)^(Dockerfile(\..*)?|.*\.dockerfile|\.npmrc)$')
        if (-not $isDockerOrNpmrc -and $rel -notlike "*.md" -and $rel -notlike "*.txt" -and `
            $rel -notmatch '\.(ps1|psm1|psd1|py|js|mjs|cjs|ts|tsx|jsx|go|rb|java|kt|cs|c|h|cpp|hpp|php|sh|bat|cmd|psm|yaml|yml|json|jsonc|toml|ini|cfg|conf|env|sql|html|css|vue|svelte|r|swift|scala|gradle|properties|tf|tfvars|hcl|xml)$') { continue }

        if (-not (Test-Path -LiteralPath $full)) { continue }
        $item = Get-Item -LiteralPath $full
        if ($item.Length -gt 1MB) { continue }
        $text = $null
        try { $text = [IO.File]::ReadAllText($full, [Text.Encoding]::UTF8) } catch { continue }
        if (-not $text) { continue }
        # [char]0 を使う: pwsh では IndexOf("`0") が IndexOf("") 相当(0)になり全ファイルを skip する
        if ($text.IndexOf([char]0) -ge 0) { continue }
        $scanned++
        $lines = $text -split "`r?`n"
        for ($i = 0; $i -lt $lines.Count; $i++) {
            foreach ($hp in $highPatterns) {
                if ($lines[$i] -match $hp.Re) {
                    $hitsHigh.Add(("{0}:{1} : {2}" -f $rel, ($i + 1), $hp.Name))
                    break
                }
            }
            foreach ($sp in $suspectPatterns) {
                if ($lines[$i] -match $sp) {
                    if ($lines[$i] -notmatch '(process\.env|os\.environ|getenv|EnvironmentVariable|\$\{[^}]*\}|<[^>]+>|xxxxx)') {
                        $hitsSuspect.Add(("{0}:{1} : 汎用代入形式" -f $rel, ($i + 1)))
                    }
                    break
                }
            }
        }
    }

    Set-Location $origLoc
    return @{
        ExitCode        = if ($hitsHigh.Count -gt 0) { 1 } elseif ($Strict -and $hitsSuspect.Count -gt 0) { 1 } else { 0 }
        Scanned         = $scanned
        HighCount       = $hitsHigh.Count
        SuspectCount    = $hitsSuspect.Count
        HighHits        = @($hitsHigh)
        SuspectHits     = @($hitsSuspect)
    }
}

# スタンドアロン実行時のみメインロジックを実行（ドットソース時はスキップ）
# ドットソース時は $MyInvocation.ScriptName が空、直接実行時は .ps1 ファイル名
if ($MyInvocation.InvocationName -ne '.' -and $MyInvocation.MyCommand.Path -and ($MyInvocation.MyCommand.Path -like "*.ps1")) {
    $ErrorActionPreference = "Continue"
    [Console]::OutputEncoding = [Text.Encoding]::UTF8

    $params = @{ ProjectDir = $ProjectDir; Exclude = $Exclude; ConfigPath = $ConfigPath }
    if ($All) { $params.All = $true }
    if ($Strict) { $params.Strict = $true }
    if ($IncludeUntracked) { $params.IncludeUntracked = $true }
    $res = Get-SecretScanResults @params

    if ($res.ExitCode -eq 2) {
        Write-Host ("[NG] {0}" -f $res.Error) -ForegroundColor Red
        exit 2
    }

    # 結果を出力（Get-SecretScanResults 内部で出力済みだが、CLI 互換のため明示）
    Write-Host ""
    Write-Host "========== Secret Scan ==========" -ForegroundColor Cyan
    Write-Host ("走査ファイル: {0} / HIGH: {1} / SUSPECT: {2}" -f $res.Scanned, $res.HighCount, $res.SuspectCount)
    foreach ($h in $res.HighHits) { Write-Host ("  [HIGH]    {0}" -f $h) -ForegroundColor Red }
    foreach ($s in $res.SuspectHits) { Write-Host ("  [SUSPECT] {0}" -f $s) -ForegroundColor Yellow }
    exit $res.ExitCode
}