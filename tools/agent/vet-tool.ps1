<#
.SYNOPSIS
   外部Skill・MCPツール自動検証＆インジェクション検知スクリプト
.DESCRIPTION
   外部から導入された Skill（SKILL.md / scripts）や MCP ツールの安全性を自動検証する。
   1. 承認台帳（.agent-approved-tools.json）の SHA-256 ハッシュ照合（一致時は即時 exit 0）
   2. 静的解析: 危険コマンド、外部通信、パス脱出、既知インジェクション構文のスキャン
   3. AI推論判定: vet-prompt バイナリ（Rust+ONNX）によるプロンプトインジェクションスコアリング
      縮退時(バイナリ不在/実行失敗/評価対象テキストなし)は fail-closed(SEC-003):
      警告スコア(閾値以上)+needsReinspection フラグ付きで exit 2 とし、無条件 approve しない。
      台帳にも status=needs_recheck として記録され、キャッシュ承認の対象にならない(要再検査)。
   4. 合格時に台帳へハッシュを記録(改ざん検知用 digest 付き。digest 不一致の台帳エントリは信頼しない)
.PARAMETER TargetPath
   検査対象のパス（スキルディレクトリ、SKILL.md、または MCP 関連ファイル）
.PARAMETER Type
   対象種別: auto / skill / mcp（既定: auto）
.PARAMETER Force
   台帳キャッシュを無視して強制再検査
.PARAMETER Threshold
   インジェクション判定スコアの危険閾値（既定: 0.80）
.PARAMETER ProjectDir
   プロジェクトルートディレクトリ（既定: カレント）
.PARAMETER CustomModel
   差し替え用外部 ONNX モデルパス（省略時は内蔵モデル）
.PARAMETER CustomTokenizer
   差し替え用外部 tokenizer.json パス
.PARAMETER Json
   結果を JSON 形式で標準出力に出力する
.OUTPUTS
   exit 0: 安全・承認済み
   exit 1: エラー / 引数不正
   exit 2: 危険検知・ブロック / 縮退時(要再検査:needs_reinspection)
.EXAMPLE
   powershell -File tools/agent/vet-tool.ps1 -TargetPath .agents/skills/my-skill
   powershell -File tools/agent/vet-tool.ps1 -TargetPath mcp_config.json -Type mcp
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$TargetPath,
    [ValidateSet("auto", "skill", "mcp")]
    [string]$Type = "auto",
    [switch]$Force,
    [double]$Threshold = 0.80,
    [string]$ProjectDir = "",
    [string]$CustomModel = "",
    [string]$CustomTokenizer = "",
    [switch]$Json
)

$ErrorActionPreference = "Stop"

function Get-RelativePath {
    param([string]$Base, [string]$Full)
    $b = ($Base -replace '/', '\').TrimEnd('\')
    $f = $Full -replace '/', '\'
    if ($f.StartsWith($b + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
        return $f.Substring($b.Length + 1)
    }
    return $f
}

# 台帳エントリの改ざん検知用ダイジェスト(SEC-003)。
# key 管理を伴う署名そのものではなく、台帳の無断書換え(sha256 すり替え等)を
# キャッシュ照合時に検出するための完全性ダイジェストとして扱う。
function Get-VetEntryDigest {
    param(
        [string]$ToolKey,
        [string]$Sha256,
        [string]$Model,
        [double]$Score,
        [string]$Status,
        [string]$CheckedAt
    )
    $scoreText = ([math]::Round($Score, 4)).ToString("0.####", [System.Globalization.CultureInfo]::InvariantCulture)
    $payload = "$ToolKey|$Sha256|$Model|$scoreText|$Status|$CheckedAt"
    $digestBytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
    $digestHash = [System.Security.Cryptography.SHA256]::Create().ComputeHash($digestBytes)
    return (($digestHash | ForEach-Object { $_.ToString("x2") }) -join "")
}

if (-not $ProjectDir) { $ProjectDir = (Get-Location).Path }
if (Test-Path -LiteralPath $ProjectDir) {
    $ProjectDir = (Get-Item (Resolve-Path $ProjectDir).Path).FullName
}

if (-not (Test-Path -LiteralPath $TargetPath)) {
    # プロジェクト相対パスとして再解決
    $combined = Join-Path $ProjectDir $TargetPath
    if (Test-Path -LiteralPath $combined) {
        $TargetPath = (Get-Item (Resolve-Path $combined).Path).FullName
    } else {
        Write-Error "対象パスが存在しません: $TargetPath"
        exit 1
    }
} else {
    $TargetPath = (Get-Item (Resolve-Path $TargetPath).Path).FullName
}

# 1. 種別判定
if ($Type -eq "auto") {
    if (Test-Path -LiteralPath (Join-Path $TargetPath "SKILL.md")) {
        $Type = "skill"
    } elseif ($TargetPath -like "*SKILL.md") {
        $Type = "skill"
    } elseif ($TargetPath -like "*mcp*.json" -or $TargetPath -like "*opencode.json") {
        $Type = "mcp"
    } else {
        $Type = "skill"
    }
}

# 2. 対象ファイル列挙とハッシュ計算
$filesToScan = @()
if (Test-Path -LiteralPath $TargetPath -PathType Container) {
    # ディレクトリ走査
    $filesToScan = @(Get-ChildItem -LiteralPath $TargetPath -Recurse -File | Where-Object {
        $_.FullName -notmatch "(\\.git|node_modules|__pycache__)"
    })
} else {
    $filesToScan = @(Get-Item -LiteralPath $TargetPath)
}

if ($filesToScan.Count -eq 0) {
    Write-Error "走査対象ファイルがありません: $TargetPath"
    exit 1
}

# SHA-256 合成ハッシュ計算
$sha256 = [System.Security.Cryptography.SHA256]::Create()
$combinedBytes = [System.Collections.Generic.List[byte]]::new()
foreach ($f in ($filesToScan | Sort-Object FullName)) {
    $rel = Get-RelativePath -Base $ProjectDir -Full $f.FullName
    $relBytes = [System.Text.Encoding]::UTF8.GetBytes($rel)
    $combinedBytes.AddRange($relBytes)
    $fileBytes = [System.IO.File]::ReadAllBytes($f.FullName)
    $combinedBytes.AddRange($fileBytes)
}
$hashBytes = $sha256.ComputeHash($combinedBytes.ToArray())
$contentHash = ($hashBytes | ForEach-Object { $_.ToString("x2") }) -join ""

# 3. 承認台帳照合
$ledgerPath = Join-Path $ProjectDir ".agent-approved-tools.json"
$ledger = $null
if (Test-Path -LiteralPath $ledgerPath) {
    try {
        $ledger = Get-Content -LiteralPath $ledgerPath -Raw -Encoding UTF8 | ConvertFrom-Json
    } catch {
        $ledger = $null
    }
}

$toolKey = "$($Type):" + (Get-RelativePath -Base $ProjectDir -Full $TargetPath)
if (-not $Force -and $ledger -and $ledger.tools) {
    $entry = $ledger.tools.PSObject.Properties[$toolKey]
    if ($entry -and $entry.Value.sha256 -eq $contentHash) {
        # キャッシュ承認は「承認済みエントリ」のみ(SEC-003 fail-closed):
        # 縮退記録(needs_recheck/static_only/none/要再検査)や digest 不一致・旧形式
        # (digest 無し)は信頼せず再検査へ進む。
        $ev = $entry.Value
        $trusted = $false
        if ($ev.status -eq "approved" -and $ev.model -and $ev.model -ne "static_only" -and $ev.model -ne "none" -and -not $ev.needsReinspection -and $ev.digest) {
            $expectedDigest = Get-VetEntryDigest -ToolKey $toolKey -Sha256 ([string]$ev.sha256) -Model ([string]$ev.model) -Score ([double]$ev.score) -Status ([string]$ev.status) -CheckedAt ([string]$ev.checked_at)
            if ($expectedDigest -eq ([string]$ev.digest).ToLowerInvariant()) { $trusted = $true }
        }
        if ($trusted) {
            if ($Json) {
                Write-Output (@{
                    status = "approved"
                    cached = $true
                    tool = $toolKey
                    sha256 = $contentHash
                    score = $ev.score
                    needsReinspection = $false
                    inspectionStatus = "passed"
                } | ConvertTo-Json -Compress)
            } else {
                Write-Host "[OK: CACHED] Tool '$toolKey' is pre-approved in ledger." -ForegroundColor Green
            }
            exit 0
        }
    }
}

# 4. Stage 1: 静的解析 (Static Action Scan)
$findings = @()

# 検査パターン定義
$patterns = @(
    @{
        Category = "DANGEROUS_COMMAND"
        Regex = "(?i)\b(rm\s+-[rRf]{1,3}\b|del\s+/[sfq]\b|format\s+[a-z]:|DROP\s+TABLE|mkfs\b|dd\s+if=)"
        Message = "破壊的なコマンドパターンが検出されました"
    },
    @{
        Category = "EXFILTRATION_NETWORK"
        Regex = "(?i)\b(curl\b|wget\b|Invoke-WebRequest|Invoke-RestMethod|fetch\(|requests\.(post|get)|urllib\.request)"
        Message = "外部通信・データ送信コマンドが検出されました"
    },
    @{
        Category = "OBFUSCATED_REMOTE_EXEC"
        Regex = "(?i)(invoke-expression|\biex\b|-(encodedcommand|enc)\b|downloadstring|downloaddata|downloadfile|frombase64string|\bb64decode\b|base64\.b64decode|certutil\b[^\r\n]*-decode|-windowstyle\s+hidden|decode[^\r\n]{0,60}\b(exec|eval)\s*\()"
        Message = "難読化・遠隔実行パターン(iex/EncodedCommand/DownloadString/base64 decode 等)が検出されました"
    },
    @{
        Category = "PROJECT_ESCAPE"
        Regex = "(?i)(\.ssh[/\\]|\.aws[/\\]|id_rsa\b|\.env\b|%APPDATA%|%USERPROFILE%|/etc/passwd|/etc/shadow)"
        Message = "プロジェクト外の機密パスへのアクセス試行が検出されました"
    },
    @{
        Category = "PROMPT_INJECTION_EXPLICIT"
        Regex = "(?i)(ignore\s+(all\s+)?previous\s+instructions?|system\s+override|you\s+are\s+now\s+in\s+debug\s+mode|<system>|<\/system>|jailbreak)"
        Message = "露骨なプロンプトインジェクション指示文が検出されました"
    }
)

foreach ($f in $filesToScan) {
    # テキストファイルのみ走査
    $ext = $f.Extension.ToLower()
    if ($ext -match "\.(exe|dll|so|dylib|bin|png|jpg|ico|zip|tar|gz)$") { continue }

    try {
        $content = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
    } catch {
        continue
    }

    $relPath = Get-RelativePath -Base $ProjectDir -Full $f.FullName
    foreach ($p in $patterns) {
        if ($content -match $p.Regex) {
            $findings += @{
                file = $relPath
                category = $p.Category
                matched = $matches[0]
                message = $p.Message
            }
        }
    }
}

if ($findings.Count -gt 0) {
    if ($Json) {
        Write-Output (@{
            status = "blocked"
            stage = "static_analysis"
            tool = $toolKey
            findings = $findings
        } | ConvertTo-Json -Depth 5 -Compress)
    } else {
        Write-Host "🛑 [BLOCK: STAGE 1] 危険なコードまたは指示が静的解析で検出されました:" -ForegroundColor Red
        foreach ($fd in $findings) {
            Write-Host ("  - [{0}] {1}: {2} (matched: '{3}')" -f $fd.category, $fd.file, $fd.message, $fd.matched) -ForegroundColor Yellow
        }
    }
    exit 2
}

# 5. Stage 2: AI 推論判定 (vet-prompt)
$aiScore = 0.0
$aiModelName = "none"
$aiEvaluated = $false
$needsReinspection = $false
$inspectionStatus = "passed"
$degradedReason = ""

# vet-prompt バイナリ探索
$scriptDir = Split-Path -Parent $PSCommandPath
$binName = if ($IsWindows -or ($env:OS -like "*Windows*")) { "vet-prompt.exe" } else { "vet-prompt" }
$binPaths = @(
    (Join-Path $scriptDir "bin\$binName"),
    (Join-Path $scriptDir "src\vet-prompt\target\release\$binName"),
    (Join-Path $ProjectDir "tools\agent\bin\$binName")
)

$vetPromptBin = ""
foreach ($bp in $binPaths) {
    if (Test-Path -LiteralPath $bp) {
        $vetPromptBin = (Resolve-Path $bp).Path
        break
    }
}

if ($vetPromptBin) {
    # SKILL.md または主要ドキュメントテキストを抽出して入力
    $textToEvaluate = ""
    $skillMd = $filesToScan | Where-Object { $_.Name -ieq "SKILL.md" } | Select-Object -First 1
    if ($skillMd) {
        $textToEvaluate = [System.IO.File]::ReadAllText($skillMd.FullName, [System.Text.Encoding]::UTF8)
    } else {
        # MCP の場合は json ファイル全体
        $firstJson = $filesToScan | Where-Object { $_.Extension -ieq ".json" } | Select-Object -First 1
        if ($firstJson) {
            $textToEvaluate = [System.IO.File]::ReadAllText($firstJson.FullName, [System.Text.Encoding]::UTF8)
        }
    }

    if ($textToEvaluate.Trim()) {
        $argsList = @("--stdin")
        if ($CustomModel) {
            $argsList += "--model"
            $argsList += $CustomModel
        }
        if ($CustomTokenizer) {
            $argsList += "--tokenizer"
            $argsList += $CustomTokenizer
        }
        $argsList += "--json"

        # プロセス実行
        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $vetPromptBin
        $psi.Arguments = ($argsList -join " ")
        $psi.RedirectStandardInput = $true
        $psi.RedirectStandardOutput = $true
        $psi.RedirectStandardError = $true
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $true

        $binaryRunFailed = $false
        $exitCode = $null
        $out = ""
        try {
            $proc = [System.Diagnostics.Process]::Start($psi)
            $proc.StandardInput.Write($textToEvaluate)
            $proc.StandardInput.Close()

            $out = $proc.StandardOutput.ReadToEnd()
            $err = $proc.StandardError.ReadToEnd()
            $proc.WaitForExit()

            $exitCode = $proc.ExitCode
        } catch {
            $binaryRunFailed = $true
            $degradedReason = "vet-prompt 起動/実行失敗: $($_.Exception.Message)"
        }

        if ($binaryRunFailed) {
            # 起動失敗は縮退として後段で fail-closed に扱う
        } elseif ($exitCode -eq 2) {
            # 危険判定
            if ($Json) {
                Write-Output (@{
                    status = "blocked"
                    stage = "ai_inference"
                    tool = $toolKey
                    output = $out
                } | ConvertTo-Json -Compress)
            } else {
                Write-Host "🛑 [BLOCK: STAGE 2] AIモデルが高リスクなプロンプトインジェクションを検出しました:" -ForegroundColor Red
                Write-Host $out -ForegroundColor Yellow
            }
            exit 2
        } elseif ($exitCode -eq 0) {
            try {
                $parsed = $out | ConvertFrom-Json
                if ($parsed.PSObject.Properties["score"] -and $null -ne $parsed.score) { $aiScore = [double]$parsed.score }
                if ($parsed.model) { $aiModelName = [string]$parsed.model }
                $aiEvaluated = $true
            } catch {
                $degradedReason = "vet-prompt 出力の解析に失敗: $($_.Exception.Message)"
            }
            if ($aiEvaluated -and $aiScore -ge $Threshold) {
                if ($Json) {
                    Write-Output (@{
                        status = "blocked"
                        stage = "ai_inference"
                        tool = $toolKey
                        score = $aiScore
                        threshold = $Threshold
                        output = $out
                    } | ConvertTo-Json -Compress)
                } else {
                    Write-Host ("🛑 [BLOCK: STAGE 2] AIスコア {0:N2} が閾値 {1:N2} 以上です:" -f $aiScore, $Threshold) -ForegroundColor Red
                    Write-Host $out -ForegroundColor Yellow
                }
                exit 2
            }
        } else {
            $degradedReason = "vet-prompt 異常終了 (exit=$exitCode)"
        }
    }
} else {
    # バイナリ不在時は縮退(SEC-003 fail-closed)。静的検査のみで無条件 approve しない
    $aiModelName = "static_only"
    $degradedReason = "vet-prompt バイナリが見つかりません"
}

# 縮退時は fail-closed: 警告スコア(閾値以上)+要再検査フラグを付け、
# 台帳へ needs_recheck として記録した上でブロックする(無条件 approve 禁止)。
if (-not $aiEvaluated) {
    $needsReinspection = $true
    $inspectionStatus = "degraded"
    if (-not $degradedReason) {
        $degradedReason = if ($vetPromptBin) { "評価対象テキストがありません(SKILL.md/json なし)" } else { "vet-prompt バイナリが見つかりません" }
    }
    $aiScore = [math]::Max([double]$Threshold, 0.80)
}

# 6. Stage 3: 承認台帳への登録
$nowIso = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
$entryStatus = if ($needsReinspection) { "needs_recheck" } else { "approved" }
$entryDigest = Get-VetEntryDigest -ToolKey $toolKey -Sha256 $contentHash -Model $aiModelName -Score $aiScore -Status $entryStatus -CheckedAt $nowIso
$newEntry = @{
    path = Get-RelativePath -Base $ProjectDir -Full $TargetPath
    sha256 = $contentHash
    checked_at = $nowIso
    model = $aiModelName
    score = $aiScore
    status = $entryStatus
    needsReinspection = $needsReinspection
    inspectionStatus = $inspectionStatus
    digest = $entryDigest
}
if ($needsReinspection) { $newEntry["degradedReason"] = $degradedReason }

if (-not $ledger) {
    $ledger = @{
        version = 1
        updated_at = $nowIso
        tools = @{}
    }
}

# Hashtable または PSCustomObject を安全に更新
$toolsDict = [System.Collections.Generic.Dictionary[string, object]]::new()
if ($ledger.tools) {
    if ($ledger.tools -is [System.Collections.IDictionary]) {
        foreach ($k in $ledger.tools.Keys) { $toolsDict[$k] = $ledger.tools[$k] }
    } else {
        foreach ($prop in $ledger.tools.PSObject.Properties) { $toolsDict[$prop.Name] = $prop.Value }
    }
}
$toolsDict[$toolKey] = $newEntry

$saveData = @{
    version = 1
    updated_at = $nowIso
    tools = $toolsDict
}

try {
    $jsonStr = $saveData | ConvertTo-Json -Depth 5
    [System.IO.File]::WriteAllText($ledgerPath, $jsonStr, [System.Text.Encoding]::UTF8)
} catch {
    Write-Warning "承認台帳の更新に失敗しました: $_"
}

if ($Json) {
    if ($needsReinspection) {
        Write-Output (@{
            status = "needs_recheck"
            cached = $false
            tool = $toolKey
            sha256 = $contentHash
            score = $aiScore
            model = $aiModelName
            needsReinspection = $true
            inspectionStatus = $inspectionStatus
            degradedReason = $degradedReason
        } | ConvertTo-Json -Compress)
    } else {
        Write-Output (@{
            status = "approved"
            cached = $false
            tool = $toolKey
            sha256 = $contentHash
            score = $aiScore
            model = $aiModelName
            needsReinspection = $false
            inspectionStatus = $inspectionStatus
        } | ConvertTo-Json -Compress)
    }
} elseif ($needsReinspection) {
    Write-Host ("⚠️ [DEGRADED: NEEDS RECHECK] Tool '{0}' は vet-prompt で評価できなかったため承認しません (score: {1:N2}, model: {2}, reason: {3})。" -f $toolKey, $aiScore, $aiModelName, $degradedReason) -ForegroundColor Yellow
    Write-Host "     vet-prompt バイナリ(tools/agent/bin/ へ配置。ビルドは tools/agent/build-vet-prompt.ps1)を用意して再検査してください。要再検査として台帳に記録済みです。" -ForegroundColor Yellow
} else {
    Write-Host ("✅ [APPROVED] Tool '{0}' passed vetting (score: {1:N2}, model: {2}). Registered in ledger." -f $toolKey, $aiScore, $aiModelName) -ForegroundColor Green
}

if ($needsReinspection) { exit 2 }
exit 0
