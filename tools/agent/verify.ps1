<#
.SYNOPSIS
   AIエージェント用 一括検証ハーネス(lint / 型チェック / テスト)
.DESCRIPTION
   プロジェクト形式を自動判定し、利用可能な検証を順に実行してサマリを表示する。
   AIエージェントは変更完了前にこのスクリプトを実行し、全項目 OK を確認すること。
   終了コード:
     0 = 全OK（[UNKNOWN] なし。既定ではテスト系 SKIP も不可）
     1 = 検証 NG / [UNKNOWN] / 必須テストが SKIP（-RequireTests 既定 ON）
     2 = 検証対象・ツールが 1 件も無い（ハーネス失敗扱い）
   ループ / CI はフラグ無し（テスト必須）。lint だけの緑は証拠にしない。
   オプトアウト: -RequireTests:$false（直接起動）/ -RequireTests 0（-File 経由）。
-File 経由では全引数が文字列になるため [bool] 束縛に失敗する。本スクリプトは
    文字列 "$false"/"False"/"0" も false として正規化する（空白パス対応）。
    プラグイン実行ポリシー: docs/verify-policies.json（{"<name>":"off|on|release"} のフラット map）と
    -SetPlugin で制御する。無指定プラグインは従来どおり自己判定で実行。全プラグインが
    ポリシー由来で SKIP され実行 0 件のときは exit 0（明示的 off は偽の緑ではない）。
    SEC-005(CI ではポリシーを信頼しない): CI 環境($env:CI/$env:GITHUB_ACTIONS 等)では
    docs/verify-policies.json を読まず -SetPlugin も無効化し、library 既定
    (verify-policies-template.json 相当: mutation=off)で上書きする。-SetPlugin は対話実行専用。
    全 SKIP 時を含む全結果で inspectionStatus(passed/failed/skipped)を
    コンソールと docs/.verify-last.json に必ず出力する。
.PARAMETER Phase
   ポリシーが release のプラグインを実行する条件のフェーズ名（既定 ""）。
.PARAMETER SetPlugin
   ポリシーの CLI 上書き。"<name>=off|on|release" 形式（カンマ連結可）。
   不正形式は exit 2（fail-fast）。CI 環境では無効化される（SEC-005: 対話のみ）。
.EXAMPLE
   .\verify.ps1
   .\verify.ps1 -ProjectDir C:\path\to\repo
   .\verify.ps1 -RequireTests:$false
   powershell -File verify.ps1 -ProjectDir "C:\path with spaces" -RequireTests 0
   .\verify.ps1 -Phase release
   .\verify.ps1 -SetPlugin mutation=on
#>
param(
    [string]$ProjectDir = ".",
    $RequireTests = $true,
    [string]$Phase = "",
    [string[]]$SetPlugin = @()
)
# -File 経由の文字列 ("$false"/"False"/"0" 等) を bool に正規化する。
# 直接起動の -RequireTests:$false（bool）もそのまま受け付ける。
if ($RequireTests -is [string]) {
    $rt = $RequireTests.Trim()
    if ($rt -match '^\$?[Ff][Aa][Ll][Ss][Ee]$' -or $rt -eq '0') { $RequireTests = $false }
    elseif ($rt -match '^\$?[Tt][Rr][Uu][Ee]$' -or $rt -eq '1') { $RequireTests = $true }
    else { Write-Error "RequireTests の値が不正です: $RequireTests (期待: `$true/`$false/0/1)"; exit 2 }
} else {
    $RequireTests = [bool]$RequireTests
}

$ErrorActionPreference = "Continue"
$results = @()
# ポリシー由来の SKIP ステップ名(design §2.1 D10: 全 SKIP がポリシー由来なら exit 0)
$script:policySkips = @()

function Get-VerifyTestStepNames {
    return @("npm run test", "pytest", "uv run pytest", "dotnet test", "go test")
}

function Get-VerifyOutcome {
    param(
        [object[]]$Results,
        [bool]$RequireTests
    )
    $list = @($Results)
    $executed = @($list | Where-Object { $_.Result -ne "[SKIP]" }).Count
    $skipped = @($list | Where-Object { $_.Result -eq "[SKIP]" }).Count
    $unknown = @($list | Where-Object { $_.Result -eq "[UNKNOWN]" }).Count
    $failedSteps = @($list | Where-Object { $_.Result -eq "[NG]" }).Count
    $testNames = Get-VerifyTestStepNames
    $testSkipped = @($list | Where-Object { $_.Result -eq "[SKIP]" -and $testNames -contains $_.Step }).Count
    if ($executed -eq 0) {
        return [pscustomobject]@{
            ExitCode         = 2
            Executed         = 0
            Skipped          = $skipped
            Unknown          = $unknown
            Failed           = $failedSteps
            TestSkipped      = $testSkipped
            InspectionStatus = "skipped"
        }
    }
    $bad = ($failedSteps -gt 0) -or ($unknown -gt 0) -or ($RequireTests -and $testSkipped -gt 0)
    return [pscustomobject]@{
        ExitCode         = $(if ($bad) { 1 } else { 0 })
        Executed         = $executed
        Skipped          = $skipped
        Unknown          = $unknown
        Failed           = $failedSteps
        TestSkipped      = $testSkipped
        InspectionStatus = $(if ($bad) { "failed" } else { "passed" })
    }
}

# 最終検証結果の記録(session-brief.ps1 / loop 復元が参照)。失敗しても本体の成否に影響させない
function Save-LastVerify {
    param(
        [int]$ExitCode,
        [object[]]$Results,
        [bool]$RequireTests
    )
    try {
        $outcome = Get-VerifyOutcome -Results $Results -RequireTests $RequireTests
        $stepsOut = @()
        foreach ($r in @($Results)) {
            $stepsOut += @{
                step   = [string]$r.Step
                result = [string]$r.Result
                detail = [string]$r.Detail
            }
        }
        $rec = [ordered]@{
            exitCode         = $ExitCode
            executed         = $outcome.Executed
            skipped          = $outcome.Skipped
            unknown          = $outcome.Unknown
            failed           = $outcome.Failed
            testSkipped      = $outcome.TestSkipped
            inspectionStatus = $outcome.InspectionStatus
            requireTests     = $RequireTests
            at               = (Get-Date -Format "yyyy-MM-dd HH:mm")
            steps            = @($stepsOut)
        }
        $docDir = Join-Path (Get-Location) "docs"
        if (-not (Test-Path -LiteralPath $docDir)) { New-Item -ItemType Directory -Path $docDir -Force | Out-Null }
        $rec | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $docDir ".verify-last.json") -Encoding UTF8
    } catch { }
}

function Invoke-Step {
    param([string]$Name, [scriptblock]$Action)
    Write-Host "==> $Name" -ForegroundColor Cyan
    $global:LASTEXITCODE = $null
    try {
        & $Action
        $code = $LASTEXITCODE
        if ($code -eq $null) {
            # ネイティブコマンド以外(終了コードを残さない実行)は不明扱い。OK扱いにしない。
            $script:results += [pscustomobject]@{ Step = $Name; Result = "[UNKNOWN]"; Detail = "終了コードなし" }
            return $false
        }
        if ($code -eq 0) {
            $script:results += [pscustomobject]@{ Step = $Name; Result = "[OK]"; Detail = "" }
            return $true
        }
    } catch {
        $code = 1
    }
    $script:results += [pscustomobject]@{ Step = $Name; Result = "[NG]"; Detail = "" }
    return $false
}

function Invoke-Skipped {
    param([string]$Name, [string]$Reason)
    $script:results += [pscustomobject]@{ Step = "$Name"; Result = "[SKIP]"; Detail = $Reason }
}

# ポリシー由来の SKIP。通常の SKIP に加えて $script:policySkips に記録する(D10 の判定用)
function Invoke-PolicySkipped {
    param([string]$Name, [string]$Reason)
    Invoke-Skipped -Name $Name -Reason $Reason
    $script:policySkips += $Name
}

function Test-CommandExists {
    param([string]$Cmd)
    return [bool](Get-Command $Cmd -ErrorAction SilentlyContinue)
}

# CI 環境の検出(SEC-005)。CI ではプロジェクト側ポリシーファイルを信頼しない。
# (005: 定義を本体先頭より前へ移動し、AGENT_VERIFY_UNITTEST での dot-source 対象に含める。呼出順・挙動は不変)
function Test-VerifyCiEnvironment {
    if ($env:GITHUB_ACTIONS -match '^(?i:true|1)$') { return $true }
    if ($env:CI -match '^(?i:true|1)$') { return $true }
    if ($env:GITLAB_CI -match '^(?i:true|1)$') { return $true }
    if ($env:BUILDKITE -match '^(?i:true|1)$') { return $true }
    if ($env:JENKINS_URL) { return $true }
    if ($env:TEAMCITY_VERSION) { return $true }
    if ($env:AGENT_VERIFY_FORCE_CI -eq "1") { return $true }
    return $false
}

# ユニットテスト用: AGENT_VERIFY_UNITTEST=1 で dot-source した場合は関数定義のみ行い本体を実行しない(005)。
# 本番では未設定のため SEC-005 / inspectionStatus の挙動は不変。
if ($env:AGENT_VERIFY_UNITTEST -eq "1") { return }

# プロジェクトディレクトリの存在確認(失敗したまま誤ディレクトリを検証する事故を防ぐ)
if (-not (Test-Path -LiteralPath $ProjectDir)) {
    Write-Host "[NG] ProjectDir が存在しません: $ProjectDir" -ForegroundColor Red
    exit 2
}
Set-Location -LiteralPath $ProjectDir

$script:isCiEnvironment = Test-VerifyCiEnvironment

# --- プラグイン実行ポリシー(design §2.1 / ADR-011) ---
# 設定: docs/verify-policies.json(CWD=プロジェクトルート相対)。CLI -SetPlugin が最優先。
# モジュール不在時は警告してポリシー無効(=現行動作)で続行する。
# SEC-005: CI 環境では docs/verify-policies.json / -SetPlugin を信頼せず、
# library 既定(verify-policies-template.json 相当: mutation=off)で上書きする。
$script:PluginPolicies = @{}
$script:policyEnabled = $false
$pluginPolicyModule = Join-Path $PSScriptRoot "lib\PluginPolicy.psm1"
try {
    Import-Module $pluginPolicyModule -Force -ErrorAction Stop
    $script:policyEnabled = $true
} catch {
    Write-Host "[warn] PluginPolicy.psm1 を読み込めません。ポリシーを無効にして現行動作で続行します: $($_.Exception.Message)" -ForegroundColor Yellow
}

# SEC-005: -SetPlugin は対話実行専用。CI では無効化する(形式検証も行わない)。
if ($script:isCiEnvironment -and $SetPlugin -and @($SetPlugin).Count -gt 0) {
    Write-Host "[warn] CI環境のため -SetPlugin は無効化されます（対話実行のみ）。library既定で実行します: $($SetPlugin -join ', ')" -ForegroundColor Yellow
    $SetPlugin = @()
}

# -File 経由では "-SetPlugin acceptance=on,web-ui=on" がカンマ入り単一要素として届く。
# 形式検証の前にカンマ区切りを展開し、複数プラグイン指定を fail-closed で受け付ける。
if ($SetPlugin -and @($SetPlugin).Count -gt 0) {
    $expandedSetPlugin = New-Object 'System.Collections.Generic.List[string]'
    foreach ($spItem in @($SetPlugin)) {
        foreach ($spPiece in ("$spItem" -split ',')) {
            [void]$expandedSetPlugin.Add("$spPiece".Trim())
        }
    }
    $SetPlugin = [string[]]$expandedSetPlugin.ToArray()
}

# -SetPlugin の形式検証(不正は fail-fast で exit 2。CLI は明示意図)
if ($SetPlugin -and @($SetPlugin).Count -gt 0) {
    foreach ($ov in @($SetPlugin)) {
        $valid = $false
        if ($script:policyEnabled -and (Get-Command Test-PluginPolicyOverrideFormat -ErrorAction SilentlyContinue)) {
            $valid = [bool](Test-PluginPolicyOverrideFormat -Override $ov)
        } else {
            $valid = ("$ov" -cmatch '^[a-zA-Z][a-zA-Z0-9-]*=(off|on|release)$')
        }
        if (-not $valid) {
            Write-Error "SetPlugin の形式が不正です: '$ov' (期待: <name>=(off|on|release))"
            exit 2
        }
    }
}

if ($script:policyEnabled) {
    if ($script:isCiEnvironment) {
        # SEC-005: CI ではプロジェクト側の docs/verify-policies.json を信頼しない。
        # verify.ps1(配布コード)自体に埋め込んだ library 既定で上書きする
        # (verify-policies-template.json と同一: mutation=off のみ。未記載プラグインは自己判定)。
        $script:PluginPolicies = @{ mutation = "off" }
        Write-Host "[warn] CI環境のため docs/verify-policies.json は信頼せず library既定 (mutation=off) で実行します（SEC-005）。" -ForegroundColor Yellow
    } else {
        $policyPath = Join-Path (Join-Path (Get-Location) "docs") "verify-policies.json"
        $importedPolicy = Import-PluginPolicyConfig -Path $policyPath
        if ($importedPolicy.Reason -ne "Success" -and $importedPolicy.Reason -ne "FileNotFound") {
            Write-Host "[warn] docs/verify-policies.json を読み込めません($($importedPolicy.Reason))。ポリシー無効で現行動作。" -ForegroundColor Yellow
        }
        # 設定はフラット map（ADR-011・ラッパ書式は誤記として廃止）
        $policyConfig = $importedPolicy.Config
        $script:PluginPolicies = Resolve-PluginPolicy -ConfigMap $policyConfig -CliOverrides $SetPlugin
    }
}

# --- Python 検証ヘルパー (Case A/B/C 決定表 & ネスト除外) ---
function Get-PyVenvCommandPath {
    param([string]$ToolName)
    $dirs = @()
    $s = Join-Path ".venv" "Scripts"
    if (Test-Path -LiteralPath $s) { $dirs += $s }
    $b = Join-Path ".venv" "bin"
    if (Test-Path -LiteralPath $b) { $dirs += $b }

    $exts = if ($env:OS -eq "Windows_NT") { @(".exe", ".cmd", ".bat", "") } else { @("", ".exe", ".cmd", ".bat") }
    foreach ($d in $dirs) {
        foreach ($ext in $exts) {
            $p = Join-Path $d ($ToolName + $ext)
            if (Test-Path -LiteralPath $p) {
                return $p
            }
        }
    }
    return $null
}

function Test-PyToolConfigured {
    param([string]$ToolName)
    $t = $ToolName.ToLowerInvariant()
    if ($t -eq "pyright") {
        if (Test-Path "pyrightconfig.json") { return $true }
        if (Test-Path "pyproject.toml") {
            $content = Get-Content "pyproject.toml" -Raw -ErrorAction SilentlyContinue
            if ($content -and ($content -match '(?m)^\[tool\.pyright')) { return $true }
        }
        return $false
    }
    if ($t -eq "mypy") {
        if ((Test-Path "mypy.ini") -or (Test-Path ".mypy.ini")) { return $true }
        if (Test-Path "pyproject.toml") {
            $content = Get-Content "pyproject.toml" -Raw -ErrorAction SilentlyContinue
            if ($content -and ($content -match '(?m)^\[tool\.mypy')) { return $true }
        }
        return $false
    }
    if ($t -eq "ruff") {
        if ((Test-Path "ruff.toml") -or (Test-Path ".ruff.toml")) { return $true }
        if (Test-Path "pyproject.toml") {
            $content = Get-Content "pyproject.toml" -Raw -ErrorAction SilentlyContinue
            if ($content -and ($content -match '(?m)^\[tool\.ruff')) { return $true }
        }
        return $false
    }
    if ($t -eq "pytest") {
        if ((Test-Path "pytest.ini") -or (Test-Path ".pytest.ini")) { return $true }
        if (Test-Path "pyproject.toml") {
            $content = Get-Content "pyproject.toml" -Raw -ErrorAction SilentlyContinue
            if ($content -and ($content -match '(?m)^\[tool\.pytest')) { return $true }
        }
        return $false
    }
    return $false
}

function Test-PyToolDeclared {
    param([string]$ToolName)
    if (Test-PyToolConfigured $ToolName) { return $true }
    $pattern = '(?i)(?<![a-z0-9_-])' + [regex]::Escape($ToolName) + '(?![a-z0-9_-])'
    $files = @("pyproject.toml", "uv.lock")
    $reqFiles = Get-ChildItem -Filter "requirements*.txt" -File -ErrorAction SilentlyContinue
    if ($reqFiles) {
        foreach ($rf in @($reqFiles)) { $files += $rf.Name }
    }
    foreach ($f in $files) {
        if (Test-Path -LiteralPath $f) {
            $raw = Get-Content -LiteralPath $f -Raw -ErrorAction SilentlyContinue
            if ($raw -and ($raw -match $pattern)) {
                return $true
            }
        }
    }
    return $false
}

function Get-PyNestedGitDirs {
    $skipTraversal = @("node_modules", ".venv", "venv", "__pycache__", ".git")
    $found = @()
    $depth1Dirs = Get-ChildItem -Directory -Force -ErrorAction SilentlyContinue
    foreach ($d1 in @($depth1Dirs)) {
        $name1 = $d1.Name
        if ($skipTraversal -contains $name1) { continue }
        $git1 = Join-Path $d1.FullName ".git"
        if (Test-Path -LiteralPath $git1) {
            $found += ($name1 -replace '\\', '/')
        } else {
            $depth2Dirs = Get-ChildItem -LiteralPath $d1.FullName -Directory -Force -ErrorAction SilentlyContinue
            foreach ($d2 in @($depth2Dirs)) {
                $name2 = $d2.Name
                if ($skipTraversal -contains $name2) { continue }
                $git2 = Join-Path $d2.FullName ".git"
                if (Test-Path -LiteralPath $git2) {
                    $found += ((Join-Path $name1 $name2) -replace '\\', '/')
                }
            }
        }
    }
    return @($found | Select-Object -Unique)
}

function Get-PyMypyExcludeRegex {
    $fixedCandidates = @("agent-setup-library", "setup-kit", ".kilo-worktrees", ".loop-worktrees", ".agent-tmp", ".venv", "venv", "node_modules", "__pycache__")
    $gitDirs = Get-PyNestedGitDirs
    $allDirs = @($fixedCandidates) + @($gitDirs) | Select-Object -Unique
    $escaped = @($allDirs | ForEach-Object { [regex]::Escape(($_ -replace '\\', '/').Trim('/')) })
    return '(^|/)((?:' + ($escaped -join '|') + '))(/|$)'
}

function Get-PyrightRealExcludeDirs {
    $workDirs = @("agent-setup-library", "setup-kit", ".kilo-worktrees", ".loop-worktrees", ".agent-tmp")
    $real = @()
    foreach ($w in $workDirs) {
        if (Test-Path -LiteralPath $w) {
            $real += ($w -replace '\\', '/')
        }
    }
    $gitDirs = Get-PyNestedGitDirs
    $real += @($gitDirs)
    return @($real | Select-Object -Unique)
}

function Get-PyrightTargets {
    if (Test-PyToolConfigured "pyright") {
        return @()
    }
    $realExcludes = Get-PyrightRealExcludeDirs
    if ($realExcludes.Count -eq 0) {
        return @()
    }

    $normExcludes = @($realExcludes | ForEach-Object { ($_ -replace '\\', '/').Trim('/') })
    $skipNames = @("node_modules", "venv", ".venv", "__pycache__", ".git")
    $targets = @()

    $rootItems = Get-ChildItem -Force -ErrorAction SilentlyContinue
    foreach ($item in @($rootItems)) {
        $name = $item.Name
        if ($name.StartsWith(".") -or ($skipNames -contains $name)) {
            continue
        }

        $normName = $name -replace '\\', '/'
        if ($normExcludes -contains $normName) {
            continue
        }

        if ($item.PSIsContainer) {
            $containsExcluded = $false
            foreach ($ex in $normExcludes) {
                if ($ex.StartsWith("$normName/")) {
                    $containsExcluded = $true
                    break
                }
            }

            if ($containsExcluded) {
                $children = Get-ChildItem -LiteralPath $item.FullName -Force -ErrorAction SilentlyContinue
                foreach ($child in @($children)) {
                    $cName = $child.Name
                    if ($cName.StartsWith(".") -or ($skipNames -contains $cName)) {
                        continue
                    }
                    $childRel = "$normName/$cName"
                    if ($normExcludes -contains $childRel) {
                        continue
                    }
                    if ($child.PSIsContainer -or ($child.Extension -eq ".py")) {
                        $targets += $childRel
                    }
                }
            } else {
                $targets += $normName
            }
        } elseif ($item.Extension -eq ".py") {
            $targets += $normName
        }
    }

    return @($targets)
}

function Invoke-PythonVerification {
    $hasVenv = (Test-Path (Join-Path ".venv" "Scripts")) -or (Test-Path (Join-Path ".venv" "bin"))
    $useUv = (Test-Path "uv.lock") -and (Test-CommandExists "uv")
    $excludeRegex = Get-PyMypyExcludeRegex
    $excludeArg = if ($env:OS -eq "Windows_NT") { "`"$excludeRegex`"" } else { $excludeRegex }
    $pyrightTargets = Get-PyrightTargets

    if ($hasVenv) {
        # --- Case A: .venv あり ---
        $venvSep = [IO.Path]::PathSeparator
        $venvScripts = Join-Path ".venv" "Scripts"
        $venvBin = Join-Path ".venv" "bin"
        if (Test-Path $venvScripts) {
            $env:Path = (Join-Path (Get-Location) $venvScripts) + $venvSep + $env:Path
            Write-Host "[info] .venv/Scripts added to PATH"
        } elseif (Test-Path $venvBin) {
            $env:Path = (Join-Path (Get-Location) $venvBin) + $venvSep + $env:Path
            Write-Host "[info] .venv/bin added to PATH"
        }

        # ruff check & format
        $ruffCmd = Get-PyVenvCommandPath "ruff"
        if ($useUv) {
            if ($ruffCmd) {
                Invoke-Step "uv run ruff check" { uv run ruff check . }
                Invoke-Step "uv run ruff format --check" { uv run ruff format --check . }
            } else {
                Invoke-Skipped "uv run ruff check" "ruff が .venv にない"
                Invoke-Skipped "uv run ruff format --check" "ruff が .venv にない"
            }
        } else {
            if ($ruffCmd) {
                Invoke-Step "ruff check" { & $ruffCmd check . }
                Invoke-Step "ruff format --check" { & $ruffCmd format --check . }
            } else {
                Invoke-Skipped "ruff check" "ruff が .venv にない"
                Invoke-Skipped "ruff format --check" "ruff が .venv にない"
            }
        }

        # mypy
        $mypyCmd = Get-PyVenvCommandPath "mypy"
        if ($useUv) {
            if ($mypyCmd) {
                Invoke-Step "uv run mypy" { uv run mypy --exclude $excludeArg . }
            } else {
                Invoke-Skipped "uv run mypy" "mypy が .venv にない"
            }
        } else {
            if ($mypyCmd) {
                Invoke-Step "mypy" { & $mypyCmd --exclude $excludeArg . }
            } else {
                Invoke-Skipped "mypy" "mypy が .venv にない"
            }
        }

        # pyright
        $pyrightCmd = Get-PyVenvCommandPath "pyright"
        if ($useUv) {
            if ($pyrightCmd) {
                if ($pyrightTargets.Count -gt 0) {
                    Invoke-Step "uv run pyright" { uv run pyright @pyrightTargets }
                } else {
                    Invoke-Step "uv run pyright" { uv run pyright }
                }
            } else {
                Invoke-Skipped "uv run pyright" "pyright が .venv にない"
            }
        } else {
            if ($pyrightCmd) {
                if ($pyrightTargets.Count -gt 0) {
                    Invoke-Step "pyright" { & $pyrightCmd @pyrightTargets }
                } else {
                    Invoke-Step "pyright" { & $pyrightCmd }
                }
            } else {
                Invoke-Skipped "pyright" "pyright が .venv にない"
            }
        }

        # pytest
        $pytestCmd = Get-PyVenvCommandPath "pytest"
        if ($useUv) {
            if ($pytestCmd) {
                Invoke-Step "uv run pytest" { uv run pytest -q }
            } else {
                Invoke-Skipped "uv run pytest" "pytest が .venv にない"
            }
        } else {
            if ($pytestCmd) {
                Invoke-Step "pytest" { & $pytestCmd -q }
            } else {
                Invoke-Skipped "pytest" "pytest が .venv にない"
            }
        }

    } elseif ($useUv) {
        # --- Case B: .venv なし & uv.lock あり & uv 存在 ---
        Write-Host "[info] uv.lock detected, using uv run"

        # ruff
        if (Test-PyToolDeclared "ruff") {
            Invoke-Step "uv run ruff check" { uv run ruff check . }
            Invoke-Step "uv run ruff format --check" { uv run ruff format --check . }
        } else {
            Invoke-Skipped "uv run ruff check" "ruff がプロジェクトに宣言されていない"
            Invoke-Skipped "uv run ruff format --check" "ruff がプロジェクトに宣言されていない"
        }

        # mypy
        if (Test-PyToolDeclared "mypy") {
            Invoke-Step "uv run mypy" { uv run mypy --exclude $excludeArg . }
        } else {
            Invoke-Skipped "uv run mypy" "mypy がプロジェクトに宣言されていない"
        }

        # pyright
        if (Test-PyToolDeclared "pyright") {
            if ($pyrightTargets.Count -gt 0) {
                Invoke-Step "uv run pyright" { uv run pyright @pyrightTargets }
            } else {
                Invoke-Step "uv run pyright" { uv run pyright }
            }
        } else {
            Invoke-Skipped "uv run pyright" "pyright がプロジェクトに宣言されていない"
        }

        # pytest
        if (Test-PyToolDeclared "pytest") {
            Invoke-Step "uv run pytest" { uv run pytest -q }
        } else {
            Invoke-Skipped "uv run pytest" "pytest がプロジェクトに宣言されていない"
        }

    } else {
        # --- Case C: .venv なし & uv.lock なし (または uv 不在) ---
        # ruff
        if (Test-CommandExists "ruff") {
            Invoke-Step "ruff check" { ruff check . }
            Invoke-Step "ruff format --check" { ruff format --check . }
        } else {
            Invoke-Skipped "ruff check" "ruff が PATH にない"
            Invoke-Skipped "ruff format --check" "ruff が PATH にない"
        }

        # mypy
        $hasMypy = Test-CommandExists "mypy"
        $pyrightConf = Test-PyToolConfigured "pyright"
        $mypyConf = Test-PyToolConfigured "mypy"
        if ($hasMypy -and (-not $pyrightConf -or $mypyConf)) {
            Invoke-Step "mypy" { mypy --exclude $excludeArg . }
        } else {
            if (-not $hasMypy) {
                Invoke-Skipped "mypy" "mypy が PATH にない"
            } else {
                Invoke-Skipped "mypy" "pyright が設定されているため mypy を抑止"
            }
        }

        # pyright
        if (Test-CommandExists "pyright") {
            if ($pyrightTargets.Count -gt 0) {
                Invoke-Step "pyright" { pyright @pyrightTargets }
            } else {
                Invoke-Step "pyright" { pyright }
            }
        } else {
            Invoke-Skipped "pyright" "pyright が PATH にない"
        }

        # pytest
        if (Test-CommandExists "pytest") {
            Invoke-Step "pytest" { pytest -q }
        } else {
            Invoke-Skipped "pytest" "pytest が PATH にない"
        }
    }
}

# --- plugins ---
$pluginDir = Join-Path $PSScriptRoot "verify-plugins"
if (Test-Path -LiteralPath $pluginDir) {
    foreach ($pf in (Get-ChildItem -LiteralPath $pluginDir -Filter *.ps1 -ErrorAction SilentlyContinue | Sort-Object Name)) {
        $pluginName = $pf.BaseName
        # ポリシーゲート(dot-source 直前): off は SKIP、release は -Phase release のときのみ実行
        if ($script:policyEnabled -and $script:PluginPolicies.ContainsKey($pluginName)) {
            $effectivePolicy = [string]$script:PluginPolicies[$pluginName]
            if (-not (Test-PluginShouldRun -EffectiveValue $effectivePolicy -Phase $Phase)) {
                $skipReason = if ($effectivePolicy -eq "release") { "policy:release" } else { "policy:$effectivePolicy" }
                Invoke-PolicySkipped "plugin:$pluginName" $skipReason
                continue
            }
        }
        try { . $pf.FullName } catch {
            $script:results += [pscustomobject]@{ Step = "plugin:$($pf.BaseName)"; Result = "[NG]"; Detail = $_.Exception.Message }
        }
    }
} else {
    # フォールバック: verify-plugins が無い場合の組み込み検証
    # --- Node.js (package.json) ---
    if (Test-Path "package.json") {
        $pkg = Get-Content "package.json" -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
        $scripts = @()
        if ($pkg -and $pkg.scripts) { $scripts = @($pkg.scripts.PSObject.Properties.Name) }

        if ($scripts.Count -gt 0) {
            if ($scripts -contains "lint") {
                Invoke-Step "npm run lint" { npm run lint }
            } else {
                Invoke-Skipped "npm run lint" "package.json に scripts.lint が無い(整備推奨)"
            }
            if ($scripts -contains "test") {
                $env:CI = "true"
                Invoke-Step "npm run test" { npm run test }
            } else {
                Invoke-Skipped "npm run test" "package.json に scripts.test が無い(整備必須)"
            }
        } else {
            Invoke-Skipped "Node.js 検証" "package.json に scripts 定義なし"
        }
    }

    # --- Python (pyproject.toml / requirements.txt / setup.py) ---
    if ((Test-Path "pyproject.toml") -or (Test-Path "requirements.txt") -or (Test-Path "setup.py")) {
        Invoke-PythonVerification
    }

    # --- .NET (*.sln / *.csproj、サブフォルダ含む) ---
    if ((Get-ChildItem -Recurse -Depth 2 -Filter "*.sln" -ErrorAction SilentlyContinue) -or (Get-ChildItem -Recurse -Depth 2 -Filter "*.csproj" -ErrorAction SilentlyContinue)) {
        if (Test-CommandExists "dotnet") {
            Invoke-Step "dotnet build" { dotnet build --nologo -v q }
            Invoke-Step "dotnet test"  { dotnet test --nologo -v q }
        } else {
            Invoke-Skipped ".NET 検証" "dotnet が PATH 上に無い"
        }
    }

    # --- Go ---
    if (Test-Path "go.mod") {
        if (Test-CommandExists "go") {
            Invoke-Step "go vet" { go vet ./... }
            Invoke-Step "go test" { go test ./... }
        } else {
            Invoke-Skipped "Go 検証" "go が PATH 上に無い"
        }
    }
}

# テスト専用: AGENT_VERIFY_TEST_UNKNOWN=1 で [UNKNOWN] ステップを追加（公開スイッチではない）
if ($env:AGENT_VERIFY_TEST_UNKNOWN -eq "1") {
    $script:results += [pscustomobject]@{ Step = "injected-unknown"; Result = "[UNKNOWN]"; Detail = "終了コードなし" }
}

# --- サマリ ---
Write-Host ""
Write-Host "========== 検証結果 ==========" -ForegroundColor Cyan
foreach ($r in $results) {
    $detail = if ($r.Detail) { " - $($r.Detail)" } else { "" }
    Write-Host ("{0,-10} {1}{2}" -f $r.Result, $r.Step, $detail)
}
$outcome = Get-VerifyOutcome -Results $results -RequireTests $RequireTests
$executed = $outcome.Executed

if ($executed -eq 0) {
    # D10: 実行 0 件が全てポリシー由来 SKIP なら「偽の緑」ではなく明示的な off。警告して exit 0。
    # 自己判定由来のみの全 SKIP は従来どおり exit 2(ハーネス失敗扱い)。
    $allSkips = @($results | Where-Object { $_.Result -eq "[SKIP]" })
    $policySkipNames = @($script:policySkips)
    $allPolicyDerived = ($allSkips.Count -gt 0) -and (@($allSkips | Where-Object { $policySkipNames -notcontains $_.Step }).Count -eq 0)
    if ($allPolicyDerived) {
        Save-LastVerify -ExitCode 0 -Results $results -RequireTests $RequireTests
        Write-Host ""
        Write-Host "[warn] ポリシーにより全プラグイン SKIP（実行 0 件）。これは明示的な off であり、偽の緑ではありません。" -ForegroundColor Yellow
        Write-Host "inspectionStatus=skipped (全SKIP:ポリシー由来。docs/.verify-last.json にも記録)" -ForegroundColor Yellow
        exit 0
    }
    # 何も検証していない状態の成功は「偽の緑」。ハーネス失敗として扱う。
    Save-LastVerify -ExitCode 2 -Results $results -RequireTests $RequireTests
    Write-Host ""
    Write-Host "inspectionStatus=skipped (全SKIP:実行0件。docs/.verify-last.json にも記録)" -ForegroundColor Red
    Write-Host "[NG] 実行された検証ステップが 0 件です。これは成功ではありません。" -ForegroundColor Red
    Write-Host "     対処: 言語構成ファイル(package.json / pyproject.toml / *.csproj / go.mod 等)の配置と、" -ForegroundColor Red
    Write-Host "     AGENTS.md の【要編集】検証コマンド欄の整備を行ってください。" -ForegroundColor Red
    exit 2
}
Write-Host ("実行 {0} 件 / SKIP {1} 件 / UNKNOWN {2} 件" -f $executed, $outcome.Skipped, $outcome.Unknown)
Write-Host ("inspectionStatus={0}" -f $outcome.InspectionStatus)
if ($outcome.Unknown -gt 0) {
    Write-Host "[NG] [UNKNOWN]（終了コードなし）は成功ではありません。" -ForegroundColor Red
}
if ($RequireTests -and $outcome.TestSkipped -gt 0) {
    Write-Host "[NG] テスト系ステップが SKIP です。ループ/CI の既定(-RequireTests)では証拠になりません。" -ForegroundColor Red
    Write-Host "     対処: scripts.test / pytest / dotnet test / go test を整備するか、-RequireTests:`$false でオプトアウト。" -ForegroundColor Red
}
$finalExit = $outcome.ExitCode
Save-LastVerify -ExitCode $finalExit -Results $results -RequireTests $RequireTests
exit $finalExit
