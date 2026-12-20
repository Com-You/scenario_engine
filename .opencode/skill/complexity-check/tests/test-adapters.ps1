<#
.SYNOPSIS
  test-adapters.ps1 - Adapters.psm1 の単体テスト（検出・実行・解析・能力・タイムアウト）。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  PowerShell 5.1 対応。作業領域と stub ツールは $env:TEMP 配下に作り、終了時に削除する。
  実ツールは使わない（ruff 等は stub / fixture で検証する）。
#>
$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
$skillRoot = Split-Path -Parent $here
Import-Module (Join-Path $here '../scripts/lib/Common.psm1') -Force
Import-Module (Join-Path $here '../scripts/lib/Adapters.psm1') -Force
Import-Module (Join-Path $here '../scripts/lib/Heuristic.psm1') -Force
. (Join-Path $here 'test-helpers.ps1')

$script:cases = 0
$script:fail = 0

function Assert-Eq($name, $got, $want) {
    $script:cases++
    if ("$got" -ceq "$want") { "PASS: $name" }
    else { $script:fail++; "FAIL: $name (got=[$got] want=[$want])" }
}

function Assert-True($name, $condition, $detail) {
    $script:cases++
    if ($condition) { "PASS: $name" }
    else { $script:fail++; "FAIL: $name ($detail)" }
}

function Assert-ThrowsCode($name, $code, [scriptblock]$sb) {
    $script:cases++
    try {
        & $sb | Out-Null
        $script:fail++
        "FAIL: $name (no throw)"
    } catch {
        $actual = $null
        if ($_.Exception.Data.Contains('Code')) { $actual = $_.Exception.Data['Code'] }
        if ("$actual" -ceq $code) { "PASS: $name" }
        else { $script:fail++; "FAIL: $name (code=[$actual] want=[$code] msg=$($_.Exception.Message))" }
    }
}

$script:workspace = New-TestWorkspace -Prefix 'adapters'

function Write-Utf8File {
    param([string]$Path, [string]$Text)
    $dir = Split-Path -Parent $Path
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    [System.IO.File]::WriteAllText($Path, $Text, (New-Object System.Text.UTF8Encoding($false)))
}

function New-PayloadFile {
    param([string]$Name, [string]$Text)
    $path = Join-Path $script:workspace ($Name + '.payload.json')
    Write-Utf8File -Path $path -Text $Text
    return $path
}

function Write-StubFile {
    param([string]$Name, [string]$Content, [switch]$Ps1)
    $extension = 'cmd'
    if ($Ps1) { $extension = 'ps1' }
    $path = Join-Path $script:workspace ($Name + '.' + $extension)
    Write-Utf8File -Path $path -Text $Content
    return $path
}

function New-JsonStub {
    param([string]$Name, [string]$Json, [string]$Version = '1.0.0', [string]$ExtraCommand = '')
    $payload = New-PayloadFile -Name $Name -Text $Json
    $template = @'
@echo off
if "%~1"=="--version" (
  echo stub-tool __VERSION__
  exit /b 0
)
__EXTRA__
type "__PAYLOAD__"
exit /b 0
'@
    $content = $template.Replace('__VERSION__', $Version).Replace('__EXTRA__', $ExtraCommand).Replace('__PAYLOAD__', $payload)
    return (Write-StubFile -Name $Name -Content $content)
}

function New-ArgsLogStub {
    param([string]$Name, [string]$Json, [string]$Version = '1.0.0', [switch]$Append)
    $payload = New-PayloadFile -Name $Name -Text $Json
    $log = Join-Path $script:workspace ($Name + '.args')
    $redirect = '>'
    if ($Append) { $redirect = '>>' }
    $template = @'
@echo off
if "%~1"=="--version" (
  echo stub-tool __VERSION__
  exit /b 0
)
__REDIRECT__ "__LOG__" echo %*
type "__PAYLOAD__"
exit /b 0
'@
    $content = $template.Replace('__VERSION__', $Version).Replace('__REDIRECT__', $redirect).Replace('__LOG__', $log).Replace('__PAYLOAD__', $payload)
    $stub = Write-StubFile -Name $Name -Content $content
    return [pscustomobject]@{ Path = $stub; ArgsLog = $log }
}

function New-MarkerStub {
    param([string]$Name, [string]$Json)
    $payload = New-PayloadFile -Name $Name -Text $Json
    $marker = Join-Path $script:workspace ($Name + '.marker')
    $template = @'
@echo off
if "%~1"=="--version" (
  echo stub-tool 1.0.0
  exit /b 0
)
> "__MARKER__" echo ran
type "__PAYLOAD__"
exit /b 0
'@
    $content = $template.Replace('__MARKER__', $marker).Replace('__PAYLOAD__', $payload)
    $stub = Write-StubFile -Name $Name -Content $content
    return [pscustomobject]@{ Path = $stub; Marker = $marker }
}

function New-MetricDefinition {
    param(
        $Rule = $null,
        $ThresholdArg = $null,
        [string]$Semantics = 'gt',
        $ValuePattern = $null,
        $FunctionPattern = $null,
        [bool]$CanEnforce = $true,
        $Verified = $null,
        $OutputField = 'message'
    )
    return [ordered]@{
        rule               = $Rule
        thresholdArg       = $ThresholdArg
        thresholdSemantics = $Semantics
        valuePattern       = $ValuePattern
        functionPattern    = $FunctionPattern
        outputField        = $OutputField
        canEnforce         = $CanEnforce
        verified           = $Verified
    }
}

function New-AdapterDefinition {
    param(
        [string]$Id,
        [string]$Kind = 'exact',
        [string[]]$Languages = @('python'),
        [int]$Priority = 10,
        [string[]]$Commands = @(),
        [string[]]$LocalBinaries = @(),
        [string[]]$ConfigFiles = @(),
        [bool]$RequireConfig = $false,
        [string]$Command = $null,
        [string[]]$InvokeArgs = @('{paths}'),
        [string]$PathMode = 'files',
        [int]$MaxFilesPerRun = 50,
        $Metrics = $null,
        [string]$Output = 'json',
        [string]$OutputShape = 'ruff-json',
        [bool]$PathArgs = $true,
        [bool]$ChangedOnly = $true,
        [string]$Confidence = 'exact'
    )
    if ($null -eq $Metrics) {
        $Metrics = [ordered]@{
            cyclomatic = (New-MetricDefinition -Rule 'C901' -ThresholdArg '--config|lint.mccabe.max-complexity={max}' -ValuePattern '\((\d+) > \d+\)' -FunctionPattern '`([^`]+)` is too complex')
        }
    }
    $detect = [ordered]@{
        commands      = @($Commands)
        localBinaries = @($LocalBinaries)
        configFiles   = @($ConfigFiles)
    }
    if ($RequireConfig) { $detect['requireConfig'] = $true }
    return [ordered]@{
        id          = $Id
        kind        = $Kind
        languages   = @($Languages)
        priority    = $Priority
        detect      = $detect
        invoke      = [ordered]@{ command = $Command; args = @($InvokeArgs); pathMode = $PathMode; maxFilesPerRun = $MaxFilesPerRun }
        metrics     = $Metrics
        output      = $Output
        outputShape = $OutputShape
        supports    = [ordered]@{ pathArgs = $PathArgs; changedOnly = $ChangedOnly }
        confidence  = $Confidence
        installHint = 'test stub'
    }
}

function Write-TestRegistryFile {
    param([object[]]$Adapters, [string]$Schema = 'complexity-linters/v1')
    $path = Join-Path $script:workspace ('linters-' + [Guid]::NewGuid().ToString('N') + '.json')
    $obj = [ordered]@{ schema = $Schema; adapters = @($Adapters) }
    Write-Utf8File -Path $path -Text ($obj | ConvertTo-Json -Depth 20)
    return $path
}

function New-TestRegistry {
    param([object[]]$Adapters)
    return (Get-AdapterDefinitions -RegistryPath (Write-TestRegistryFile -Adapters $Adapters))
}

function New-TestConfig {
    param($Prefer = @{}, $Thresholds = $null, $Overrides = @())
    if ($null -eq $Thresholds) {
        $Thresholds = @{ function = @{ cyclomatic = @{ report = 2; warn = 3; fail = 4 } } }
    }
    return @{
        Schema         = 'complexity-config/v1'
        Mode           = 'advisory'
        BaselinePath   = 'docs/complexity-baseline.json'
        Include        = @()
        Exclude        = @()
        TimeoutSeconds = 30
        Thresholds     = $Thresholds
        BaselinePolicy = @{ failOn = 'new-or-worse' }
        Gate           = @{ allowNoTools = $false }
        Heuristic      = @{ canFail = $false }
        AdaptersPrefer = $Prefer
        Overrides      = @($Overrides)
    }
}

function New-SourceFile {
    param([string]$Relative)
    $path = Join-Path $script:workspace $Relative
    $dir = Split-Path -Parent $path
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
    if (-not (Test-Path -LiteralPath $path)) { [System.IO.File]::WriteAllText($path, '# fixture') }
    return $path
}

function Get-DefinitionById {
    param($Definitions, [string]$Id)
    return @($Definitions | Where-Object { $_.id -eq $Id })[0]
}

$ruffJson = @'
[
  {
    "code": "C901",
    "message": "`simple` is too complex (4 > 10)",
    "filename": "app.py",
    "location": { "row": 2, "column": 5 }
  }
]
'@

try {
    # ===================== Get-AdapterDefinitions =====================
    $realRegistryPath = Join-Path $skillRoot 'references/linters.json'
    $realDefinitions = @(Get-AdapterDefinitions -RegistryPath $realRegistryPath)
    Assert-Eq 'D1 real registry adapter count' $realDefinitions.Count 6
    $realIds = @($realDefinitions | ForEach-Object { $_.id } | Sort-Object)
    Assert-Eq 'D2 real registry ids' ($realIds -join ',') 'biome,clippy,eslint,golangci-lint,heuristic-powershell,ruff'

    Assert-ThrowsCode 'D3 unknown schema' 'COMPLEXITY_LINTERS_INVALID' {
        Get-AdapterDefinitions -RegistryPath (Write-TestRegistryFile -Adapters @((New-AdapterDefinition -Id 'x' -Command 'x')) -Schema 'complexity-linters/v2')
    }

    $missingOutput = New-AdapterDefinition -Id 'x' -Command 'x'
    $missingOutput.Remove('output')
    Assert-ThrowsCode 'D4 missing required field (output)' 'COMPLEXITY_LINTERS_INVALID' {
        Get-AdapterDefinitions -RegistryPath (Write-TestRegistryFile -Adapters @($missingOutput))
    }

    $badShape = New-AdapterDefinition -Id 'x' -Command 'x' -OutputShape 'unknown-shape'
    Assert-ThrowsCode 'D5 unknown outputShape' 'COMPLEXITY_LINTERS_INVALID' {
        Get-AdapterDefinitions -RegistryPath (Write-TestRegistryFile -Adapters @($badShape))
    }

    $badDetect = New-AdapterDefinition -Id 'x' -Command 'x'
    $badDetect['detect'].Remove('commands')
    Assert-ThrowsCode 'D6 missing detect.commands' 'COMPLEXITY_LINTERS_INVALID' {
        Get-AdapterDefinitions -RegistryPath (Write-TestRegistryFile -Adapters @($badDetect))
    }

    Assert-ThrowsCode 'D7 duplicate adapter id' 'COMPLEXITY_LINTERS_INVALID' {
        Get-AdapterDefinitions -RegistryPath (Write-TestRegistryFile -Adapters @((New-AdapterDefinition -Id 'dup' -Command 'x'), (New-AdapterDefinition -Id 'dup' -Command 'x')))
    }

    # ===================== 出力 shape の解析 =====================
    $fixtureRoot = Join-Path $here 'fixtures/tool-output'

    $ruffDefinition = Get-DefinitionById -Definitions $realDefinitions -Id 'ruff'
    $ruffText = [System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'ruff.json'))
    $ruffFindings = @(ConvertFrom-AdapterOutput -Shape 'ruff-json' -Text $ruffText -Adapter $ruffDefinition -Root $script:workspace)
    Assert-Eq 'P1 ruff count' $ruffFindings.Count 1
    Assert-Eq 'P2 ruff file' $ruffFindings[0].File 'library/skills/complexity-check/tests/fixtures/python/complex.py'
    Assert-Eq 'P3 ruff line' $ruffFindings[0].Line 3
    Assert-Eq 'P4 ruff function' $ruffFindings[0].Function 'choose'
    Assert-Eq 'P5 ruff value' $ruffFindings[0].Value 4
    Assert-Eq 'P6 ruff metric' $ruffFindings[0].Metric 'cyclomatic'

    $eslintDefinition = Get-DefinitionById -Definitions $realDefinitions -Id 'eslint'
    $eslintText = [System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'eslint.json'))
    $eslintFindings = @(ConvertFrom-AdapterOutput -Shape 'eslint-json' -Text $eslintText -Adapter $eslintDefinition -Root $script:workspace)
    Assert-Eq 'P7 eslint count' $eslintFindings.Count 2
    Assert-Eq 'P8 eslint file' $eslintFindings[0].File 'src/router.ts'
    Assert-Eq 'P9 eslint line' $eslintFindings[0].Line 14
    Assert-Eq 'P10 eslint function' $eslintFindings[0].Function 'choose'
    Assert-Eq 'P11 eslint value' $eslintFindings[0].Value 12
    Assert-Eq 'P12 eslint language' $eslintFindings[0].Language 'typescript'
    Assert-Eq 'P13 eslint second value' $eslintFindings[1].Value 21

    $biomeDefinition = Get-DefinitionById -Definitions $realDefinitions -Id 'biome'
    $biomeText = [System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'biome.json'))
    $biomeFindings = @(ConvertFrom-AdapterOutput -Shape 'biome-json' -Text $biomeText -Adapter $biomeDefinition -Root $script:workspace)
    Assert-Eq 'P14 biome count' $biomeFindings.Count 1
    Assert-Eq 'P15 biome file' $biomeFindings[0].File 'src/app.ts'
    Assert-Eq 'P16 biome line' $biomeFindings[0].Line 18
    Assert-Eq 'P17 biome metric' $biomeFindings[0].Metric 'cognitive'
    Assert-Eq 'P18 biome value' $biomeFindings[0].Value 14

    $golangciDefinition = Get-DefinitionById -Definitions $realDefinitions -Id 'golangci-lint'
    $golangciText = [System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'golangci.json'))
    $golangciFindings = @(ConvertFrom-AdapterOutput -Shape 'golangci-json' -Text $golangciText -Adapter $golangciDefinition -Root $script:workspace)
    Assert-Eq 'P19 golangci count' $golangciFindings.Count 2
    Assert-Eq 'P20 golangci file' $golangciFindings[0].File 'internal/server/handler.go'
    Assert-Eq 'P21 golangci line' $golangciFindings[0].Line 42
    Assert-Eq 'P22 golangci function' $golangciFindings[0].Function 'Handle'
    Assert-Eq 'P23 golangci metrics' (@($golangciFindings | ForEach-Object { $_.Metric } | Sort-Object) -join ',') 'cognitive,cyclomatic'
    Assert-Eq 'P24 golangci cognitive value' (@($golangciFindings | Where-Object { $_.Metric -eq 'cognitive' })[0].Value) 27
    Assert-Eq 'P25 golangci cyclomatic value' (@($golangciFindings | Where-Object { $_.Metric -eq 'cyclomatic' })[0].Value) 18

    $clippyDefinition = Get-DefinitionById -Definitions $realDefinitions -Id 'clippy'
    $clippyText = [System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'clippy.txt'))
    $clippyFindings = @(ConvertFrom-AdapterOutput -Shape 'clippy-text' -Text $clippyText -Adapter $clippyDefinition -Root $script:workspace)
    Assert-Eq 'P26 clippy count' $clippyFindings.Count 1
    Assert-Eq 'P27 clippy file' $clippyFindings[0].File 'src/handler.rs'
    Assert-Eq 'P28 clippy line' $clippyFindings[0].Line 12
    Assert-Eq 'P29 clippy function' $clippyFindings[0].Function 'handle'
    Assert-Eq 'P30 clippy metric' $clippyFindings[0].Metric 'cognitive'
    Assert-True 'P31 clippy value unavailable' ($null -eq $clippyFindings[0].Value) ('value=' + $clippyFindings[0].Value)

    $clippyErrorText = "error: this function has high cognitive complexity`n`n --> src/handler.rs:30:1`n |`n 30 | fn big() {"
    $clippyErrorFindings = @(ConvertFrom-AdapterOutput -Shape 'clippy-text' -Text $clippyErrorText -Adapter $clippyDefinition -Root $script:workspace)
    Assert-Eq 'P31b clippy error count' $clippyErrorFindings.Count 1
    Assert-Eq 'P31b clippy error file' $clippyErrorFindings[0].File 'src/handler.rs'
    Assert-Eq 'P31b clippy error line' $clippyErrorFindings[0].Line 30
    Assert-Eq 'P31b clippy error metric' $clippyErrorFindings[0].Metric 'cognitive'

    $heuristicDefinition = Get-DefinitionById -Definitions $realDefinitions -Id 'heuristic-powershell'
    $samplePs1 = New-SourceFile -Relative 'sample.ps1'
    Write-Utf8File -Path $samplePs1 -Text ([System.IO.File]::ReadAllText((Join-Path $here 'fixtures/powershell/sample.ps1')))
    $heuristicRaw = @(Measure-PowerShellComplexity -Path $samplePs1)
    $heuristicJson = ConvertTo-Json -InputObject $heuristicRaw -Depth 5
    $heuristicParsed = @(ConvertFrom-AdapterOutput -Shape 'powershell-heuristic' -Text $heuristicJson -Adapter $heuristicDefinition -Root $script:workspace)
    Assert-Eq 'P32 heuristic shape count' $heuristicParsed.Count $heuristicRaw.Count
    Assert-Eq 'P33 heuristic shape file' $heuristicParsed[0].File 'sample.ps1'
    Assert-Eq 'P34 heuristic shape confidence' $heuristicParsed[0].Confidence 'heuristic'

    Assert-ThrowsCode 'P35 broken JSON throws' 'COMPLEXITY_ADAPTER_OUTPUT_INVALID' {
        ConvertFrom-AdapterOutput -Shape 'ruff-json' -Text '{ broken' -Adapter $ruffDefinition -Root $script:workspace
    }

    # ===================== 実行・能力モデル =====================
    $appPy = New-SourceFile -Relative 'app.py'

    # --- ruff stub: used / gt / 閾値引数 / semanticsVerified ---
    $ruffStub = New-ArgsLogStub -Name 'ruff-ok' -Json $ruffJson -Version 'ruff 0.16.4'
    $ruffMetric = New-MetricDefinition -Rule 'C901' -ThresholdArg '--config|lint.mccabe.max-complexity={max}' -ValuePattern '\((\d+) > \d+\)' -FunctionPattern '`([^`]+)` is too complex' -Verified '2026-12-05 ruff 0.16.4'
    $ruffAdapter = New-AdapterDefinition -Id 'ruff' -Commands @($ruffStub.Path) -Command $ruffStub.Path -InvokeArgs @('check', '--output-format', 'json', '{thresholdArgs}', '{paths}') -Metrics ([ordered]@{ cyclomatic = $ruffMetric })
    $ruffConfig = New-TestConfig
    $ruffResult = Invoke-ComplexityAdapters -Definitions @($ruffAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E1 ruff tools' @($ruffResult.Tools).Count 1
    Assert-Eq 'E2 ruff status' $ruffResult.Tools[0].Status 'used'
    Assert-Eq 'E3 ruff metrics' ($ruffResult.Tools[0].Metrics -join ',') 'cyclomatic'
    Assert-True 'E4 ruff version' ($ruffResult.Tools[0].Version -like '*0.16.4*') ('version=' + $ruffResult.Tools[0].Version)
    Assert-True 'E5 ruff semanticsVerified' ($ruffResult.Tools[0].SemanticsVerified) 'expected true'
    Assert-Eq 'E6 ruff findings' @($ruffResult.Findings).Count 1
    Assert-Eq 'E7 ruff finding value' $ruffResult.Findings[0].Value 4
    $ruffArgs = [System.IO.File]::ReadAllText($ruffStub.ArgsLog)
    Assert-True 'E8 ruff gt threshold T' ($ruffArgs.Contains('lint.mccabe.max-complexity=2')) $ruffArgs

    # --- gte: T+1 が渡る ---
    $gteJson = @'
[
  { "code": "C901", "message": "`choose` is too complex (5 >= 2)", "filename": "app.py", "location": { "row": 3 } }
]
'@
    $gteStub = New-ArgsLogStub -Name 'gte-stub' -Json $gteJson -Version 'gte 1.0.0'
    $gteMetric = New-MetricDefinition -Rule 'C901' -ThresholdArg '--max|complexity={max}' -Semantics 'gte' -ValuePattern '\((\d+) >= \d+\)' -FunctionPattern '`([^`]+)` is too complex'
    $gteAdapter = New-AdapterDefinition -Id 'gte-tool' -Commands @($gteStub.Path) -Command $gteStub.Path -InvokeArgs @('{thresholdArgs}', '{paths}') -Metrics ([ordered]@{ cyclomatic = $gteMetric })
    $gteResult = Invoke-ComplexityAdapters -Definitions @($gteAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E9 gte status' $gteResult.Tools[0].Status 'used'
    $gteArgs = [System.IO.File]::ReadAllText($gteStub.ArgsLog)
    Assert-True 'E10 gte passes T+1' ($gteArgs.Contains('complexity=3')) $gteArgs

    # --- 二重計上なし: prefer 順の1本だけ実行 ---
    $markerA = New-MarkerStub -Name 'marker-a' -Json $ruffJson
    $markerB = New-MarkerStub -Name 'marker-b' -Json $ruffJson
    $adapterA = New-AdapterDefinition -Id 'tool-a' -Priority 10 -Commands @($markerA.Path) -Command $markerA.Path
    $adapterB = New-AdapterDefinition -Id 'tool-b' -Priority 20 -Commands @($markerB.Path) -Command $markerB.Path
    $preferConfig = New-TestConfig -Prefer @{ python = @('tool-b', 'tool-a') }
    $dedupeResult = Invoke-ComplexityAdapters -Definitions @($adapterA, $adapterB) -Files @($appPy) -Config $preferConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E11 dedupe tools count' @($dedupeResult.Tools).Count 1
    Assert-Eq 'E12 dedupe preferred tool' $dedupeResult.Tools[0].Tool 'tool-b'
    Assert-True 'E13 preferred stub ran' (Test-Path -LiteralPath $markerB.Marker) 'marker-b missing'
    Assert-True 'E14 non-preferred stub not run' (-not (Test-Path -LiteralPath $markerA.Marker)) 'marker-a should not exist'
    Assert-Eq 'E15 dedupe findings' @($dedupeResult.Findings).Count 1
    Assert-Eq 'E16 dedupe finding tool' $dedupeResult.Findings[0].Tool 'tool-b'

    # --- 未導入: skipped / not-installed ---
    $missingAdapter = New-AdapterDefinition -Id 'missing-tool' -Commands @('complexity-definitely-not-installed-xyz') -Command 'complexity-definitely-not-installed-xyz'
    $missingResult = Invoke-ComplexityAdapters -Definitions @($missingAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E17 not installed status' $missingResult.Tools[0].Status 'skipped'
    Assert-Eq 'E18 not installed reason' $missingResult.Tools[0].ReasonCode 'not-installed'
    Assert-Eq 'E19 not installed findings' @($missingResult.Findings).Count 0

    # --- no-config (requireConfig) ---
    $noConfigMarker = New-MarkerStub -Name 'no-config' -Json $ruffJson
    $noConfigAdapter = New-AdapterDefinition -Id 'needs-config' -Commands @($noConfigMarker.Path) -Command $noConfigMarker.Path -ConfigFiles @('missing-config.toml') -RequireConfig $true
    $noConfigResult = Invoke-ComplexityAdapters -Definitions @($noConfigAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E20 no-config status' $noConfigResult.Tools[0].Status 'skipped'
    Assert-Eq 'E21 no-config reason' $noConfigResult.Tools[0].ReasonCode 'no-config'
    Assert-True 'E22 no-config not executed' (-not (Test-Path -LiteralPath $noConfigMarker.Marker)) 'marker should not exist'

    # --- opaque: 実行しない ---
    $opaqueMarker = New-MarkerStub -Name 'opaque' -Json $ruffJson
    $opaqueAdapter = New-AdapterDefinition -Id 'opaque-lint' -Kind 'opaque' -Commands @($opaqueMarker.Path) -Command $opaqueMarker.Path
    $opaqueResult = Invoke-ComplexityAdapters -Definitions @($opaqueAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E23 opaque status' $opaqueResult.Tools[0].Status 'skipped'
    Assert-Eq 'E24 opaque reason' $opaqueResult.Tools[0].ReasonCode 'cannot-enforce-threshold'
    Assert-True 'E25 opaque not executed' (-not (Test-Path -LiteralPath $opaqueMarker.Marker)) 'opaque command must not run'

    # --- タイムアウト: error / timeout + 子プロセスが残らない ---
    $powershellExe = (Get-Command powershell -ErrorAction SilentlyContinue).Source
    if (-not $powershellExe) { $powershellExe = [System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName }
    $slowPs1 = Join-Path $script:workspace 'slow-stub.ps1'
    $slowChildPid = Join-Path $script:workspace 'slow-stub.childpid'
    $slowPayload = New-PayloadFile -Name 'slow-stub' -Text $ruffJson
    $slowTemplate = @'
param()
$child = Start-Process -FilePath '__EXE__' -ArgumentList @('-NoProfile','-Command','Start-Sleep -Seconds 30') -WindowStyle Hidden -PassThru
[System.IO.File]::WriteAllText('__CHILD__', [string]$child.Id)
Start-Sleep -Seconds 15
[System.IO.File]::ReadAllText('__PAYLOAD__')
'@
    Write-Utf8File -Path $slowPs1 -Text ($slowTemplate.Replace('__EXE__', $powershellExe).Replace('__CHILD__', $slowChildPid).Replace('__PAYLOAD__', $slowPayload))
    $slowAdapter = New-AdapterDefinition -Id 'slow-tool' -Commands @($powershellExe) -Command $powershellExe -InvokeArgs @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $slowPs1, '{paths}')
    try {
        $slowResult = Invoke-ComplexityAdapters -Definitions @($slowAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 1
        Assert-Eq 'E26 timeout status' $slowResult.Tools[0].Status 'error'
        Assert-Eq 'E27 timeout reason' $slowResult.Tools[0].ReasonCode 'timeout'
        $deadline = (Get-Date).AddSeconds(5)
        while (-not (Test-Path -LiteralPath $slowChildPid) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 100 }
        Assert-True 'E28 timeout child pid recorded' (Test-Path -LiteralPath $slowChildPid) 'child pid file missing'
        if (Test-Path -LiteralPath $slowChildPid) {
            $childId = [int]([System.IO.File]::ReadAllText($slowChildPid))
            Start-Sleep -Milliseconds 500
            $alive = Get-Process -Id $childId -ErrorAction SilentlyContinue
            Assert-True 'E29 timeout child process killed' ($null -eq $alive) ('child ' + $childId + ' still running')
            if ($null -ne $alive) { Stop-Process -Id $childId -Force -ErrorAction SilentlyContinue }
        }
    } finally {
        if (Test-Path -LiteralPath $slowChildPid) {
            $leftover = [int]([System.IO.File]::ReadAllText($slowChildPid))
            Stop-Process -Id $leftover -Force -ErrorAction SilentlyContinue
        }
    }

    # --- 有界出力: 10 MiB 上限 (テストでは小さい上限) で切り詰め・ハングしない ---
    $bigText = "warning: this function has a high cognitive complexity`n`n --> src/handler.rs:12:1`n" + ('x' * 200000)
    $bigPayload = New-PayloadFile -Name 'big-output' -Text $bigText
    $bigTemplate = @'
@echo off
if "%~1"=="--version" (
  echo stub-tool 1.0.0
  exit /b 0
)
type "__PAYLOAD__"
exit /b 0
'@
    $bigStub = Write-StubFile -Name 'big-output' -Content ($bigTemplate.Replace('__PAYLOAD__', $bigPayload))
    $bigMetric = New-MetricDefinition -Rule 'clippy::cognitive_complexity' -CanEnforce $false
    $bigAdapter = New-AdapterDefinition -Id 'big-tool' -Languages @('rust') -Commands @($bigStub) -Command $bigStub -Output 'text' -OutputShape 'clippy-text' -Metrics ([ordered]@{ cognitive = $bigMetric })
    $bigSource = New-SourceFile -Relative 'handler.rs'
    $bigWatch = [System.Diagnostics.Stopwatch]::StartNew()
    $bigResult = Invoke-ComplexityAdapters -Definitions @($bigAdapter) -Files @($bigSource) -Config @{ Thresholds = @{ function = @{ cognitive = @{ report = 1; warn = 2; fail = 3 } } }; AdaptersPrefer = @{}; Overrides = @() } -Root $script:workspace -TimeoutSeconds 20 -MaxOutputBytes 2048
    $bigWatch.Stop()
    Assert-True 'E30 bounded output truncated' ($bigResult.Tools[0].OutputTruncated) 'expected truncation'
    Assert-True 'E31 bounded output no timeout' ($bigResult.Tools[0].Status -ne 'error') ('status=' + $bigResult.Tools[0].Status)
    Assert-True 'E32 bounded output finishes fast' ($bigWatch.Elapsed.TotalSeconds -lt 30) ('seconds=' + $bigWatch.Elapsed.TotalSeconds)
    Assert-Eq 'E33 bounded output findings parsed from prefix' @($bigResult.Findings).Count 1

    # --- report-only: findings は返るが used に数えない ---
    $biomeStub = New-JsonStub -Name 'biome-stub' -Json ([System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'biome.json'))) -Version 'biome 1.5.0'
    $biomeMetric = New-MetricDefinition -Rule 'lint/complexity/noExcessiveCognitiveComplexity' -ThresholdArg $null -CanEnforce $false -ValuePattern 'Excessive cognitive complexity \((\d+) > \d+\)'
    $biomeAdapter = New-AdapterDefinition -Id 'biome' -Languages @('typescript') -Commands @($biomeStub) -Command $biomeStub -OutputShape 'biome-json' -Metrics ([ordered]@{ cognitive = $biomeMetric })
    $tsSource = New-SourceFile -Relative 'src/app.ts'
    $biomeConfig = New-TestConfig -Thresholds @{ function = @{ cognitive = @{ report = 1; warn = 2; fail = 3 } } }
    $biomeResult = Invoke-ComplexityAdapters -Definitions @($biomeAdapter) -Files @($tsSource) -Config $biomeConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E34 report-only status' $biomeResult.Tools[0].Status 'report-only'
    Assert-Eq 'E35 report-only reason' $biomeResult.Tools[0].ReasonCode 'cannot-enforce-threshold'
    Assert-Eq 'E36 report-only findings retained' @($biomeResult.Findings).Count 1
    Assert-Eq 'E37 report-only finding value' $biomeResult.Findings[0].Value 14

    # --- golangci: 一時 YAML は $env:TEMP 配下、プロジェクト設定があれば parse に降格 ---
    $goSource = New-SourceFile -Relative 'internal/server/handler.go'
    $goConfigCopy = Join-Path $script:workspace 'golangci-config-copy.yml'
    $goArgsLog = Join-Path $script:workspace 'golangci.args'
    $goPayload = New-PayloadFile -Name 'golangci' -Text ([System.IO.File]::ReadAllText((Join-Path $fixtureRoot 'golangci.json')))
    $goTemplate = @'
@echo off
if "%~1"=="--version" (
  echo golangci-lint 1.61.0
  exit /b 0
)
> "__LOG__" echo %*
:loop
if "%~1"=="" goto done
if "%~1"=="--config" (
  copy /y "%~2" "__COPY__" >nul
)
shift
goto loop
:done
type "__PAYLOAD__"
exit /b 0
'@
    $goStub = Write-StubFile -Name 'golangci-stub' -Content ($goTemplate.Replace('__LOG__', $goArgsLog).Replace('__COPY__', $goConfigCopy).Replace('__PAYLOAD__', $goPayload))
    $goMetric = New-MetricDefinition -Rule 'gocyclo' -ThresholdArg '--config|gocyclo.min-complexity={max}' -ValuePattern 'cyclomatic complexity (\d+)' -FunctionPattern 'func `([^`]+)`'
    $goAdapter = New-AdapterDefinition -Id 'golangci-lint' -Languages @('go') -Commands @($goStub) -Command $goStub -ConfigFiles @('.golangci.yml') -InvokeArgs @('run', '--config', '{tempConfig}', '--enable', '{rules}', '{paths}') -OutputShape 'golangci-json' -Metrics ([ordered]@{ cyclomatic = $goMetric })
    $goConfig = New-TestConfig
    $goResult = Invoke-ComplexityAdapters -Definitions @($goAdapter) -Files @($goSource) -Config $goConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E38 golangci status used' $goResult.Tools[0].Status 'used'
    $goArgs = [System.IO.File]::ReadAllText($goArgsLog)
    Assert-True 'E39 golangci temp config under TEMP' ($goArgs.IndexOf([System.IO.Path]::GetTempPath(), [System.StringComparison]::OrdinalIgnoreCase) -ge 0) $goArgs
    Assert-True 'E40 golangci temp config name' ($goArgs.Contains('complexity-golangci-')) $goArgs
    Assert-True 'E41 golangci temp YAML has threshold' ([System.IO.File]::ReadAllText($goConfigCopy).Contains('min-complexity: 2')) ([System.IO.File]::ReadAllText($goConfigCopy))
    Assert-True 'E42 golangci no temp file inside Root' (@(Get-ChildItem -LiteralPath $script:workspace -Filter 'complexity-golangci-*' -ErrorAction SilentlyContinue).Count -eq 0) 'temp config leaked into Root'

    Write-Utf8File -Path (Join-Path $script:workspace '.golangci.yml') -Text "linters-settings:`n  gocyclo:`n    min-complexity: 99`n"
    $goProjectResult = Invoke-ComplexityAdapters -Definitions @($goAdapter) -Files @($goSource) -Config $goConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E43 golangci project config status' $goProjectResult.Tools[0].Status 'report-only'
    Assert-Eq 'E44 golangci project config reason' $goProjectResult.Tools[0].ReasonCode 'cannot-enforce-threshold'
    $goProjectArgs = [System.IO.File]::ReadAllText($goArgsLog)
    Assert-True 'E45 golangci uses project config' ($goProjectArgs.Contains('.golangci.yml')) $goProjectArgs

    # --- semanticsVerified: 版不一致は false ---
    $mismatchStub = New-JsonStub -Name 'ruff-mismatch' -Json $ruffJson -Version 'ruff 0.17.0'
    $mismatchMetric = New-MetricDefinition -Rule 'C901' -ThresholdArg '--config|lint.mccabe.max-complexity={max}' -ValuePattern '\((\d+) > \d+\)' -FunctionPattern '`([^`]+)` is too complex' -Verified '2026-12-05 ruff 0.16.4'
    $mismatchAdapter = New-AdapterDefinition -Id 'ruff-mismatch' -Commands @($mismatchStub) -Command $mismatchStub -Metrics ([ordered]@{ cyclomatic = $mismatchMetric })
    $mismatchResult = Invoke-ComplexityAdapters -Definitions @($mismatchAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-True 'E46 semanticsVerified false on version mismatch' (-not $mismatchResult.Tools[0].SemanticsVerified) 'expected false'

    $unverifiedMetric = New-MetricDefinition -Rule 'C901' -ThresholdArg $null -CanEnforce $false -ValuePattern '\((\d+) > \d+\)' -FunctionPattern '`([^`]+)` is too complex' -Verified $null
    $unverifiedAdapter = New-AdapterDefinition -Id 'unverified' -Commands @($ruffStub.Path) -Command $ruffStub.Path -Metrics ([ordered]@{ cyclomatic = $unverifiedMetric })
    $unverifiedResult = Invoke-ComplexityAdapters -Definitions @($unverifiedAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-True 'E47 semanticsVerified false without verified record' (-not $unverifiedResult.Tools[0].SemanticsVerified) 'expected false'

    # --- 作業ディレクトリは Root ---
    $cwdLog = Join-Path $script:workspace 'cwd.log'
    $cwdTemplate = @'
@echo off
if "%~1"=="--version" (
  echo stub-tool 1.0.0
  exit /b 0
)
> "__LOG__" echo %CD%
type "__PAYLOAD__"
exit /b 0
'@
    $cwdPayload = New-PayloadFile -Name 'cwd' -Text $ruffJson
    $cwdStub = Write-StubFile -Name 'cwd-stub' -Content ($cwdTemplate.Replace('__LOG__', $cwdLog).Replace('__PAYLOAD__', $cwdPayload))
    $cwdAdapter = New-AdapterDefinition -Id 'cwd-tool' -Commands @($cwdStub) -Command $cwdStub
    Invoke-ComplexityAdapters -Definitions @($cwdAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10 | Out-Null
    $cwdActual = [System.IO.File]::ReadAllText($cwdLog).Trim()
    $cwdExpected = (Get-Item -LiteralPath $script:workspace).FullName.TrimEnd('\')
    $cwdNormalized = (Get-Item -LiteralPath $cwdActual).FullName.TrimEnd('\')
    Assert-True 'E48 working directory is Root' ($cwdNormalized -ieq $cwdExpected) ('cwd=' + $cwdActual + ' expected=' + $cwdExpected)

    # --- 引数配列: 日本語 + 空白パス (PS 5.1 は ConvertTo-WindowsCommandLine) ---
    $jpDir = Join-Path $script:workspace '日本語 空白'
    New-Item -ItemType Directory -Path $jpDir -Force | Out-Null
    $jpFile = Join-Path $jpDir 'sample.py'
    [System.IO.File]::WriteAllText($jpFile, '# jp')
    $argLog = Join-Path $script:workspace 'arglog.txt'
    $argPayload = New-PayloadFile -Name 'arglog' -Text $ruffJson
    $argTemplate = @'
param()
[System.IO.File]::WriteAllText('__LOG__', ($args -join "`n"), (New-Object System.Text.UTF8Encoding($false)))
[System.IO.File]::ReadAllText('__PAYLOAD__')
'@
    $argStub = Write-StubFile -Name 'arg-stub' -Ps1 -Content ($argTemplate.Replace('__LOG__', $argLog).Replace('__PAYLOAD__', $argPayload))
    $argAdapter = New-AdapterDefinition -Id 'arg-tool' -Commands @($powershellExe) -Command $powershellExe -InvokeArgs @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $argStub, '{paths}')
    Invoke-ComplexityAdapters -Definitions @($argAdapter) -Files @($jpFile) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 20 | Out-Null
    $argText = [System.IO.File]::ReadAllText($argLog)
    Assert-True 'E49 japanese/space path passed as one argument' ($argText.Contains($jpFile)) $argText

    # --- heuristic adapter は report-only / confidence=heuristic ---
    $heuristicConfig = New-TestConfig -Thresholds @{ function = @{ cyclomatic = @{ report = 2; warn = 3; fail = 4 } } }
    $heuristicResult = Invoke-ComplexityAdapters -Definitions @($heuristicDefinition) -Files @($samplePs1) -Config $heuristicConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E50 heuristic status' $heuristicResult.Tools[0].Status 'report-only'
    Assert-Eq 'E51 heuristic confidence' $heuristicResult.Tools[0].Confidence 'heuristic'
    Assert-True 'E52 heuristic findings' (@($heuristicResult.Findings).Count -gt 0) 'no heuristic findings'
    Assert-True 'E53 heuristic finding confidence' ($heuristicResult.Findings[0].Confidence -eq 'heuristic') $heuristicResult.Findings[0].Confidence

    # --- 解析不能は error / parse-error ---
    $brokenStub = New-JsonStub -Name 'broken-output' -Json 'this is not json {{{'
    $brokenAdapter = New-AdapterDefinition -Id 'broken-tool' -Commands @($brokenStub) -Command $brokenStub
    $brokenResult = Invoke-ComplexityAdapters -Definitions @($brokenAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E54 broken output status' $brokenResult.Tools[0].Status 'error'
    Assert-Eq 'E55 broken output reason' $brokenResult.Tools[0].ReasonCode 'parse-error'

    # --- 非 0 終了でも JSON が解析できれば findings を採用 ---
    $exitPayload = New-PayloadFile -Name 'exit2' -Text $ruffJson
    $exitTemplate = @'
@echo off
if "%~1"=="--version" (
  echo stub-tool 1.0.0
  exit /b 0
)
type "__PAYLOAD__"
exit /b 2
'@
    $exitStub = Write-StubFile -Name 'exit2-stub' -Content ($exitTemplate.Replace('__PAYLOAD__', $exitPayload))
    $exitAdapter = New-AdapterDefinition -Id 'exit2-tool' -Commands @($exitStub) -Command $exitStub
    $exitResult = Invoke-ComplexityAdapters -Definitions @($exitAdapter) -Files @($appPy) -Config $ruffConfig -Root $script:workspace -TimeoutSeconds 10
    Assert-Eq 'E56 nonzero exit with valid JSON status' $exitResult.Tools[0].Status 'used'
    Assert-Eq 'E57 nonzero exit with valid JSON findings' @($exitResult.Findings).Count 1
} finally {
    Remove-TestWorkspace -Path $script:workspace
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
