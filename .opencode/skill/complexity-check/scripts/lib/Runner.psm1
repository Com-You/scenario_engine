# Runner.psm1 - complexity-check の実行配線（CLI とテストの共通入口）
# 依存: 同ディレクトリの各モジュール。PowerShell 5.1+ / 外部依存なし。
# 設計: docs/design/complexity-check.md「アーキテクチャ」「CLI」

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -Force
Import-Module (Join-Path $PSScriptRoot 'Config.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Discovery.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Heuristic.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Adapters.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Normalize.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Baseline.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Gate.psm1') -Force -DisableNameChecking
Import-Module (Join-Path $PSScriptRoot 'Report.psm1') -Force -DisableNameChecking

function Get-RunnerValue {
    param($Object, [string]$Name)
    if ($null -eq $Object) { return $null }
    if ($Object -is [System.Collections.IDictionary]) {
        foreach ($key in $Object.Keys) { if ([string]$key -ieq $Name) { return $Object[$key] } }
        return $null
    }
    foreach ($prop in $Object.PSObject.Properties) {
        if ($prop.Name -ieq $Name) { return $prop.Value }
    }
    return $null
}

function Resolve-RunnerRoot {
    param([string]$Root)
    $cwd = (Get-Location).Path
    $candidate = $Root
    if (-not [System.IO.Path]::IsPathRooted($candidate)) { $candidate = Join-Path $cwd $candidate }
    $rootFull = [System.IO.Path]::GetFullPath($candidate)
    $rootFull = Resolve-ContainedPath -Root $rootFull -Path '.'
    if (-not [System.IO.Directory]::Exists($rootFull)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_INVALID' -Message ("Root directory not found: {0}" -f $rootFull))
    }
    return $rootFull
}

function Initialize-ComplexityConfig {
    <#
    .SYNOPSIS
      references/complexity-config.example.json を設定先へコピーする（既存は上書きしない）。
    .OUTPUTS
      PSCustomObject: { Created (bool), Path (string) }
    #>
    [CmdletBinding()]
    param(
        [string]$Root = '.',
        [string]$ConfigPath = 'docs/complexity-config.json'
    )
    $rootFull = Resolve-RunnerRoot -Root $Root
    $skillRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    $defaultsPath = Join-Path $skillRoot 'references/complexity-config.example.json'
    $target = Resolve-ContainedPath -Root $rootFull -Path $ConfigPath -ForWrite
    if ([System.IO.File]::Exists($target)) {
        return [pscustomobject]@{ Created = $false; Path = $target }
    }
    $directory = [System.IO.Path]::GetDirectoryName($target)
    if (-not [string]::IsNullOrWhiteSpace($directory) -and -not [System.IO.Directory]::Exists($directory)) {
        [System.IO.Directory]::CreateDirectory($directory) | Out-Null
    }
    Copy-Item -LiteralPath $defaultsPath -Destination $target
    return [pscustomobject]@{ Created = $true; Path = $target }
}

function Invoke-ComplexityCheck {
    <#
    .SYNOPSIS
      設定読込からレポート生成までの一連を実行し、テキストと終了コードを返す。
    .DESCRIPTION
      CLI（measure-complexity.ps1）と統合テストの共通入口。プロセスを終了させない。
      設定・使い方エラーは例外（呼び出し元が exit 2 に写像）。
    .OUTPUTS
      PSCustomObject: { Text (string), ExitCode (int), BaselineUpdated (bool) }
    #>
    [CmdletBinding()]
    param(
        [string]$Root = '.',
        [string[]]$Path = @('.'),
        [string]$ConfigPath = 'docs/complexity-config.json',
        [string]$BaselinePath = '',
        [switch]$ChangedOnly,
        [string]$BaseRef = 'HEAD',
        [switch]$Gate,
        [switch]$NoBaseline,
        [switch]$AllowNoTools,
        [switch]$UpdateBaseline,
        [ValidateSet('md', 'json')][string]$Format = 'md',
        [switch]$NoTimestamp,
        [string]$OutFile = ''
    )

    $rootFull = Resolve-RunnerRoot -Root $Root
    $skillRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    $defaultsPath = Join-Path $skillRoot 'references/complexity-config.example.json'
    $registryPath = Join-Path $skillRoot 'references/linters.json'

    $complexityConfig = Get-ComplexityConfig -Root $rootFull -ConfigPath $ConfigPath -DefaultsPath $defaultsPath

    $effectiveBaseline = $BaselinePath
    if ([string]::IsNullOrWhiteSpace($effectiveBaseline)) { $effectiveBaseline = [string](Get-RunnerValue -Object $complexityConfig -Name 'baseline') }
    if ([string]::IsNullOrWhiteSpace($effectiveBaseline)) { $effectiveBaseline = 'docs/complexity-baseline.json' }

    $mode = 'advisory'
    if ([string](Get-RunnerValue -Object $complexityConfig -Name 'mode') -ieq 'gate') { $mode = 'gate' }
    if ($Gate) { $mode = 'gate' }

    $targetResult = Get-TargetFiles -Root $rootFull -Config $complexityConfig -Path $Path -ChangedOnly:$ChangedOnly -BaseRef $BaseRef
    $files = @($targetResult.Files)

    $definitions = @(Get-AdapterDefinitions -RegistryPath $registryPath)
    $timeoutSeconds = [int](Get-RunnerValue -Object $complexityConfig -Name 'timeoutSeconds')
    if ($timeoutSeconds -lt 1) { $timeoutSeconds = 120 }
    $adapterResult = Invoke-ComplexityAdapters -Definitions $definitions -Files ([string[]]$files) -Config $complexityConfig -Root $rootFull -TimeoutSeconds $timeoutSeconds
    $toolResults = @($adapterResult.Tools)
    $rawFindings = @($adapterResult.Findings)

    $normalized = Convert-ToFindings -RawFindings $rawFindings -ToolResults $toolResults -Files $files -Config $complexityConfig -Root $rootFull
    $findings = @($normalized.Findings)
    $coverage = @($normalized.Coverage)

    if ($UpdateBaseline) {
        $params = @{
            Root     = $rootFull
            Path     = $effectiveBaseline
            Findings = $findings
            Config   = $complexityConfig
        }
        if ($ChangedOnly) {
            $params.Merge = $true
            $params.ScopeFiles = [string[]]$files
        }
        $written = Write-Baseline @params
        $writtenCount = 0
        if ($null -ne $written) { $writtenCount = @($written.Findings).Count }
        return [pscustomobject]@{
            Text            = ("[ok] baseline updated: {0} ({1} findings)" -f $effectiveBaseline, $writtenCount)
            ExitCode        = 0
            BaselineUpdated = $true
        }
    }

    $baselineObject = Read-Baseline -Root $rootFull -Path $effectiveBaseline
    $comparison = Compare-Baseline -Findings $findings -Baseline $baselineObject -Root $rootFull

    $decision = Get-GateDecision -Findings $findings -BaselineComparison $comparison -ToolResults $toolResults -Config $complexityConfig -Mode $mode -NoBaseline:$NoBaseline -AllowNoTools:$AllowNoTools

    $scopeType = 'all'
    $scopeBase = $null
    if ($ChangedOnly) { $scopeType = 'changed'; $scopeBase = $BaseRef }
    $skipped = Get-RunnerValue -Object $targetResult -Name 'Skipped'
    $result = [pscustomobject]@{
        schema      = 'complexity-report/v1'
        generatedAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
        mode        = $mode
        scope       = [pscustomobject]@{
            type         = $scopeType
            base         = $scopeBase
            root         = '.'
            files        = $files.Count
            tooLarge     = [int](Get-RunnerValue -Object $skipped -Name 'TooLarge')
            binary       = [int](Get-RunnerValue -Object $skipped -Name 'Binary')
            reparsePoint = [int](Get-RunnerValue -Object $skipped -Name 'ReparsePoint')
        }
        tools       = $toolResults
        coverage    = $coverage
        findings    = $findings
        baseline    = $comparison
        gate        = $decision
    }

    $text = Format-ComplexityReport -Result $result -Format $Format -NoTimestamp:$NoTimestamp

    if (-not [string]::IsNullOrWhiteSpace($OutFile)) {
        $outPath = Resolve-ContainedPath -Root $rootFull -Path $OutFile -ForWrite
        $outDir = [System.IO.Path]::GetDirectoryName($outPath)
        if (-not [string]::IsNullOrWhiteSpace($outDir) -and -not [System.IO.Directory]::Exists($outDir)) {
            [System.IO.Directory]::CreateDirectory($outDir) | Out-Null
        }
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText($outPath, $text + "`n", $utf8NoBom)
    }

    return [pscustomobject]@{
        Text            = $text
        ExitCode        = [int]$decision.ExitCode
        BaselineUpdated = $false
    }
}

Export-ModuleMember -Function Invoke-ComplexityCheck, Initialize-ComplexityConfig
