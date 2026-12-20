# Adapters.psm1 - complexity-check の外部 linter 検出・実行・解析
# 利用者: measure-complexity.ps1 (entry) / Normalize.ps1
# 依存: PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
#        Common.psm1 (Read-JsonFile / Resolve-ContainedPath / Get-RelativePathNormalized /
#        Convert-GlobToRegex / ConvertTo-WindowsCommandLine / New-ComplexityError) を利用する。
# 注意: ツール失敗は例外にせず ToolResult に記録する (throw しない)。

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop
Import-Module (Join-Path $PSScriptRoot 'Heuristic.psm1') -ErrorAction Stop

$script:AdapterKnownShapes = @(
    'ruff-json', 'eslint-json', 'biome-json', 'golangci-json', 'clippy-text', 'powershell-heuristic'
)

$script:AdapterExtensionLanguage = @{
    '.py'  = 'python'
    '.ts'  = 'typescript'
    '.tsx' = 'typescript'
    '.js'  = 'javascript'
    '.jsx' = 'javascript'
    '.go'  = 'go'
    '.rs'  = 'rust'
    '.ps1' = 'powershell'
}

# --- 汎用ヘルパ ---

function Get-AdapterPropertyValue {
    # IDictionary / PSCustomObject のどちらからもプロパティを取る
    param($Object, [string]$Name)
    if ($null -eq $Object) { return $null }
    if ($Object -is [System.Collections.IDictionary]) {
        foreach ($key in $Object.Keys) {
            if ([string]$key -ieq $Name) { return $Object[$key] }
        }
        return $null
    }
    $prop = $Object.PSObject.Properties[$Name]
    if ($null -ne $prop) { return $prop.Value }
    return $null
}

function Test-AdapterPropertyExists {
    param($Object, [string]$Name)
    if ($null -eq $Object) { return $false }
    if ($Object -is [System.Collections.IDictionary]) {
        foreach ($key in $Object.Keys) {
            if ([string]$key -ieq $Name) { return $true }
        }
        return $false
    }
    return ($null -ne $Object.PSObject.Properties[$Name])
}

function Get-AdapterPropertyNames {
    param($Object)
    if ($null -eq $Object) { return @() }
    if ($Object -is [System.Collections.IDictionary]) {
        return @($Object.Keys | ForEach-Object { [string]$_ })
    }
    return @($Object.PSObject.Properties | Where-Object { $_.MemberType -eq 'NoteProperty' -or $_.MemberType -eq 'Property' } | ForEach-Object { $_.Name })
}

function Get-AdapterStringArray {
    param($Value)
    if ($null -eq $Value) { return @() }
    return @(@($Value) | ForEach-Object { [string]$_ })
}

function Get-AdapterConfigValue {
    param($Config, [string]$Name)
    return (Get-AdapterPropertyValue -Object $Config -Name $Name)
}

function Get-AdapterRegexOptions {
    $options = [System.Text.RegularExpressions.RegexOptions]::CultureInvariant
    if ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT) {
        $options = $options -bor [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
    }
    return $options
}

# --- レジストリ ---

function Assert-AdapterRegistryEntry {
    param($Adapter, [int]$Index)

    $label = "adapters[$Index]"
    if ($null -eq $Adapter) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0} is null." -f $label))
    }
    $id = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'id')
    if ([string]::IsNullOrWhiteSpace($id)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.id is required." -f $label))
    }
    $label = "adapter '$id'"

    $kind = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'kind')
    if (@('exact', 'heuristic', 'opaque') -notcontains $kind) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.kind must be exact/heuristic/opaque." -f $label))
    }

    $languages = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $Adapter -Name 'languages'))
    if ($languages.Count -eq 0) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.languages must be a non-empty array." -f $label))
    }

    $priority = Get-AdapterPropertyValue -Object $Adapter -Name 'priority'
    if ($null -eq $priority -or -not ($priority -is [int] -or $priority -is [long] -or $priority -is [double] -or $priority -is [decimal])) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.priority must be a number." -f $label))
    }

    $detect = Get-AdapterPropertyValue -Object $Adapter -Name 'detect'
    if ($null -eq $detect) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.detect is required." -f $label))
    }
    foreach ($field in @('commands', 'localBinaries', 'configFiles')) {
        if (-not (Test-AdapterPropertyExists -Object $detect -Name $field)) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.detect.{1} is required." -f $label, $field))
        }
        $value = Get-AdapterPropertyValue -Object $detect -Name $field
        if ($null -ne $value -and $value -isnot [System.Array] -and $value -isnot [string]) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.detect.{1} must be an array." -f $label, $field))
        }
    }

    $invoke = Get-AdapterPropertyValue -Object $Adapter -Name 'invoke'
    if ($null -eq $invoke) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.invoke is required." -f $label))
    }
    $command = Get-AdapterPropertyValue -Object $invoke -Name 'command'
    if ($kind -ne 'heuristic' -and [string]::IsNullOrWhiteSpace([string]$command)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.invoke.command is required for kind '{1}'." -f $label, $kind))
    }
    foreach ($field in @('args', 'pathMode', 'maxFilesPerRun')) {
        if (-not (Test-AdapterPropertyExists -Object $invoke -Name $field)) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.invoke.{1} is required." -f $label, $field))
        }
    }
    $pathMode = [string](Get-AdapterPropertyValue -Object $invoke -Name 'pathMode')
    if (@('files', 'workspace') -notcontains $pathMode) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.invoke.pathMode must be files/workspace." -f $label))
    }
    $maxFiles = Get-AdapterPropertyValue -Object $invoke -Name 'maxFilesPerRun'
    $maxFilesInt = 0
    if ($null -eq $maxFiles -or -not [int]::TryParse([string]$maxFiles, [ref]$maxFilesInt) -or $maxFilesInt -lt 1) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.invoke.maxFilesPerRun must be a positive integer." -f $label))
    }

    $metrics = Get-AdapterPropertyValue -Object $Adapter -Name 'metrics'
    if ($null -eq $metrics) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.metrics is required." -f $label))
    }
    $metricNames = @(Get-AdapterPropertyNames -Object $metrics)
    if ($metricNames.Count -eq 0) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.metrics must not be empty." -f $label))
    }
    foreach ($metricName in $metricNames) {
        $metric = Get-AdapterPropertyValue -Object $metrics -Name $metricName
        if ($null -eq $metric) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.metrics.{1} is required." -f $label, $metricName))
        }
        $semantics = [string](Get-AdapterPropertyValue -Object $metric -Name 'thresholdSemantics')
        if (@('gt', 'gte') -notcontains $semantics) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.metrics.{1}.thresholdSemantics must be gt/gte." -f $label, $metricName))
        }
        $canEnforce = Get-AdapterPropertyValue -Object $metric -Name 'canEnforce'
        if ($null -eq $canEnforce -or $canEnforce -isnot [bool]) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.metrics.{1}.canEnforce must be a boolean." -f $label, $metricName))
        }
    }

    $output = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'output')
    if (@('json', 'text') -notcontains $output) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.output must be json/text." -f $label))
    }
    $shape = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'outputShape')
    if ($script:AdapterKnownShapes -notcontains $shape) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.outputShape is unknown: '{1}'." -f $label, $shape))
    }

    $supports = Get-AdapterPropertyValue -Object $Adapter -Name 'supports'
    if ($null -eq $supports) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.supports is required." -f $label))
    }
    foreach ($field in @('pathArgs', 'changedOnly')) {
        $value = Get-AdapterPropertyValue -Object $supports -Name $field
        if ($null -eq $value -or $value -isnot [bool]) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.supports.{1} must be a boolean." -f $label, $field))
        }
    }

    $confidence = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'confidence')
    if (@('exact', 'heuristic') -notcontains $confidence) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.confidence must be exact/heuristic." -f $label))
    }
    $installHint = Get-AdapterPropertyValue -Object $Adapter -Name 'installHint'
    if ([string]::IsNullOrWhiteSpace([string]$installHint)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("{0}.installHint is required." -f $label))
    }
}

function Get-AdapterDefinitions {
    <#
    .SYNOPSIS
      linters.json を読み、スキーマと必須フィールドを検証してアダプタ定義を返す。
    .DESCRIPTION
      schema は complexity-linters/v1 のみ。id の重複・必須フィールド欠落・
      未知の outputShape などは COMPLEXITY_LINTERS_INVALID。
    .OUTPUTS
      PSCustomObject[] (adapters)
    #>
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$RegistryPath)

    $registry = Read-JsonFile -Path $RegistryPath
    $schema = [string](Get-AdapterPropertyValue -Object $registry -Name 'schema')
    if ($schema -ne 'complexity-linters/v1') {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("Unsupported linters registry schema: '{0}'." -f $schema))
    }
    $adapters = Get-AdapterPropertyValue -Object $registry -Name 'adapters'
    if ($null -eq $adapters) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message 'Linters registry has no adapters array.')
    }
    $list = @(@($adapters))
    if ($list.Count -eq 0) {
        throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message 'Linters registry adapters array is empty.')
    }

    $seen = @{}
    for ($i = 0; $i -lt $list.Count; $i++) {
        Assert-AdapterRegistryEntry -Adapter $list[$i] -Index $i
        $id = [string](Get-AdapterPropertyValue -Object $list[$i] -Name 'id')
        if ($seen.ContainsKey($id)) {
            throw (New-ComplexityError -Code 'COMPLEXITY_LINTERS_INVALID' -Message ("Duplicate adapter id: '{0}'." -f $id))
        }
        $seen[$id] = $true
    }
    return $list
}

# --- 検出 ---

function Test-AdapterDetection {
    # commands (PATH) / localBinaries (Root 配下) / configFiles (Root 配下) を確認する。
    # detect.requireConfig が true のときだけ設定ファイルを必須にする。
    param($Adapter, [string]$Root)

    $kind = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'kind')
    $detect = Get-AdapterPropertyValue -Object $Adapter -Name 'detect'
    $commands = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $detect -Name 'commands'))
    $localBinaries = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $detect -Name 'localBinaries'))
    $configFiles = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $detect -Name 'configFiles'))

    $configFile = $null
    foreach ($relative in $configFiles) {
        if ([string]::IsNullOrWhiteSpace($relative)) { continue }
        $candidate = Join-Path $Root $relative
        if (Test-Path -LiteralPath $candidate -PathType Leaf) { $configFile = $candidate; break }
    }

    if ($kind -eq 'heuristic') {
        return [pscustomobject]@{ Available = $true; Reason = $null; CommandPath = $null; ConfigFile = $configFile }
    }

    $commandPath = $null
    foreach ($command in $commands) {
        if ([string]::IsNullOrWhiteSpace($command)) { continue }
        $resolved = Resolve-AdapterCommandPath -Command $command -Root $Root
        if ($resolved) { $commandPath = $resolved; break }
    }
    if (-not $commandPath) {
        foreach ($relative in $localBinaries) {
            if ([string]::IsNullOrWhiteSpace($relative)) { continue }
            $candidate = Join-Path $Root $relative
            if (Test-Path -LiteralPath $candidate -PathType Leaf) { $commandPath = $candidate; break }
        }
    }

    if (-not $commandPath) {
        return [pscustomobject]@{ Available = $false; Reason = 'not-installed'; CommandPath = $null; ConfigFile = $configFile }
    }

    $requireConfig = [bool](Get-AdapterPropertyValue -Object $detect -Name 'requireConfig')
    if ($requireConfig -and $configFiles.Count -gt 0 -and -not $configFile) {
        return [pscustomobject]@{ Available = $false; Reason = 'no-config'; CommandPath = $commandPath; ConfigFile = $null }
    }

    return [pscustomobject]@{ Available = $true; Reason = $null; CommandPath = $commandPath; ConfigFile = $configFile }
}

function Resolve-AdapterCommandPath {
    param([string]$Command, [string]$Root)
    if ([string]::IsNullOrWhiteSpace($Command)) { return $null }
    $resolved = Get-Command -Name $Command -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($null -ne $resolved) {
        if ($resolved.PSObject.Properties['Source'] -and $resolved.Source) { return [string]$resolved.Source }
        if ($resolved.PSObject.Properties['Path'] -and $resolved.Path) { return [string]$resolved.Path }
        return [string]$resolved.Name
    }
    $candidate = Join-Path $Root $Command
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
    return $null
}

# --- プロセス実行 ---

function Stop-AdapterProcessTree {
    # .NET Core は Kill($true)。.NET Framework は taskkill /PID /T /F の後に Kill()。
    param($Process)
    if ($null -eq $Process) { return }
    if ($PSVersionTable.PSEdition -eq 'Core') {
        try { $Process.Kill($true); return } catch { }
    }
    if ($env:SystemRoot -and (Test-Path -LiteralPath $env:SystemRoot -PathType Container)) {
        $taskkill = Join-Path (Join-Path $env:SystemRoot 'System32') 'taskkill.exe'
        if (Test-Path -LiteralPath $taskkill -PathType Leaf) {
            $old = $ErrorActionPreference
            try {
                $ErrorActionPreference = 'Continue'
                & $taskkill /PID ([int]$Process.Id) /T /F 2>&1 | Out-Null
            } catch {
            } finally {
                $ErrorActionPreference = $old
            }
        }
    }
    try { $Process.Kill() } catch { }
}

function Invoke-AdapterProcess {
    <#
    .SYNOPSIS
      タイムアウト・有界出力つきで外部プロセスを実行する。
    .DESCRIPTION
      返り値は StdOut / StdErr（どちらも上限で切り詰め）/ ExitCode / TimedOut / OutputTruncated。
      MemoryStream は finally で Dispose する。
    .DESCRIPTION
      引数は配列。.NET Core は ArgumentList、.NET Framework は
      ConvertTo-WindowsCommandLine で Arguments を構築する。
      stdout/stderr は非同期で読み、最大 MaxOutputBytes まで保持する。
      タイムアウト時はプロセスツリーを kill する。
    #>
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [string[]]$Arguments = @(),
        [Parameter(Mandatory)][string]$WorkingDirectory,
        [int]$TimeoutMs = 120000,
        [int]$MaxOutputBytes = 10485760
    )

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.WorkingDirectory = $WorkingDirectory
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true
    try { $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
    try { $psi.StandardErrorEncoding = [System.Text.Encoding]::UTF8 } catch { }

    if ($null -ne $psi.PSObject.Properties['ArgumentList']) {
        foreach ($argument in @($Arguments)) { $psi.ArgumentList.Add([string]$argument) }
    } else {
        $psi.Arguments = ConvertTo-WindowsCommandLine -Arguments $Arguments
    }

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $psi
    $outStream = $null
    $errStream = $null
    $outMemory = New-Object System.IO.MemoryStream
    $errMemory = New-Object System.IO.MemoryStream
    $timedOut = $false
    $truncated = $false
    $exitCode = $null

    try {
        [void]$process.Start()
        $outStream = $process.StandardOutput.BaseStream
        $errStream = $process.StandardError.BaseStream
        $outBuffer = New-Object byte[] 8192
        $errBuffer = New-Object byte[] 8192
        $outTask = $outStream.ReadAsync($outBuffer, 0, $outBuffer.Length)
        $errTask = $errStream.ReadAsync($errBuffer, 0, $errBuffer.Length)
        $stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

        while ($true) {
            $progress = $false
            if ($null -ne $outTask -and $outTask.IsCompleted) {
                try {
                    $count = [int]$outTask.Result
                    if ($count -gt 0) {
                        $remaining = $MaxOutputBytes - $outMemory.Length
                        if ($remaining -gt 0) { $outMemory.Write($outBuffer, 0, [int][Math]::Min($count, $remaining)) }
                        if ($count -gt $remaining) { $truncated = $true }
                        $outTask = $outStream.ReadAsync($outBuffer, 0, $outBuffer.Length)
                    } else {
                        $outTask = $null
                    }
                    $progress = $true
                } catch {
                    $outTask = $null
                }
            }
            if ($null -ne $errTask -and $errTask.IsCompleted) {
                try {
                    $count = [int]$errTask.Result
                    if ($count -gt 0) {
                        $remaining = $MaxOutputBytes - $errMemory.Length
                        if ($remaining -gt 0) { $errMemory.Write($errBuffer, 0, [int][Math]::Min($count, $remaining)) }
                        if ($count -gt $remaining) { $truncated = $true }
                        $errTask = $errStream.ReadAsync($errBuffer, 0, $errBuffer.Length)
                    } else {
                        $errTask = $null
                    }
                    $progress = $true
                } catch {
                    $errTask = $null
                }
            }
            if ($process.HasExited -and $null -eq $outTask -and $null -eq $errTask) { break }
            if ($stopwatch.ElapsedMilliseconds -ge $TimeoutMs) { $timedOut = $true; break }
            if (-not $progress) { Start-Sleep -Milliseconds 10 }
        }

        if ($timedOut) { Stop-AdapterProcessTree -Process $process }
        [void]$process.WaitForExit(5000)
        try {
            if ($process.HasExited) { $exitCode = [int]$process.ExitCode }
        } catch {
        }
    } finally {
        try { $process.Dispose() } catch { }
        try { if ($null -ne $outMemory) { $outMemory.Dispose() } } catch { }
        try { if ($null -ne $errMemory) { $errMemory.Dispose() } } catch { }
    }

    $stdout = [System.Text.Encoding]::UTF8.GetString($outMemory.ToArray())
    $stderr = [System.Text.Encoding]::UTF8.GetString($errMemory.ToArray())
    if ($stdout.Length -gt 0 -and [int][char]$stdout[0] -eq 0xFEFF) { $stdout = $stdout.Substring(1) }
    if ($stderr.Length -gt 0 -and [int][char]$stderr[0] -eq 0xFEFF) { $stderr = $stderr.Substring(1) }

    return [pscustomobject]@{
        StdOut        = $stdout
        StdErr        = $stderr
        ExitCode      = $exitCode
        TimedOut      = $timedOut
        Truncated     = $truncated
    }
}

# --- 閾値・設定 ---

function Get-AdapterConfiguredMetricNames {
    # 設定に非 null の閾値がある指標名 (function / file 両スコープ)。
    param($Config)
    $names = New-Object System.Collections.Generic.List[string]
    $thresholds = Get-AdapterConfigValue -Config $Config -Name 'Thresholds'
    foreach ($scopeName in @('function', 'file')) {
        $scope = Get-AdapterPropertyValue -Object $thresholds -Name $scopeName
        if ($null -eq $scope) { continue }
        foreach ($metricName in @(Get-AdapterPropertyNames -Object $scope)) {
            $metric = Get-AdapterPropertyValue -Object $scope -Name $metricName
            foreach ($level in @('report', 'warn', 'fail')) {
                $value = Get-AdapterPropertyValue -Object $metric -Name $level
                if ($null -ne $value) {
                    if (-not $names.Contains($metricName)) { $names.Add($metricName) }
                    break
                }
            }
        }
    }
    return $names.ToArray()
}

function Merge-AdapterTable {
    param($Base, $Override)
    $result = @{}
    foreach ($key in @(Get-AdapterPropertyNames -Object $Base)) {
        $result[$key] = Get-AdapterPropertyValue -Object $Base -Name $key
    }
    foreach ($key in @(Get-AdapterPropertyNames -Object $Override)) {
        $value = Get-AdapterPropertyValue -Object $Override -Name $key
        $existing = $null
        if ($result.ContainsKey($key)) { $existing = $result[$key] }
        if ($existing -is [System.Collections.IDictionary] -and $value -is [System.Collections.IDictionary]) {
            $result[$key] = Merge-AdapterTable -Base $existing -Override $value
        } else {
            $result[$key] = $value
        }
    }
    return $result
}

function Get-AdapterEffectiveThreshold {
    # overrides を適用した後の 1 指標の最小閾値 (report/warn/fail の非 null 最小)。
    param($Config, [string]$Metric, [string]$RelativePath)

    $scopeName = 'function'
    if ($Metric -eq 'cyclomaticTotal') { $scopeName = 'file' }

    $thresholds = Get-AdapterConfigValue -Config $Config -Name 'Thresholds'
    $scope = Get-AdapterPropertyValue -Object $thresholds -Name $scopeName
    $metricTable = Get-AdapterPropertyValue -Object $scope -Name $Metric

    $levels = @{ report = $null; warn = $null; fail = $null }
    foreach ($level in @('report', 'warn', 'fail')) {
        $levels[$level] = Get-AdapterPropertyValue -Object $metricTable -Name $level
    }

    $overrides = Get-AdapterConfigValue -Config $Config -Name 'Overrides'
    if ($null -ne $overrides) {
        $options = Get-AdapterRegexOptions
        foreach ($entry in @($overrides)) {
            $pattern = [string](Get-AdapterPropertyValue -Object $entry -Name 'path')
            if ([string]::IsNullOrWhiteSpace($pattern)) { continue }
            $regex = Convert-GlobToRegex -Pattern $pattern
            if (-not [regex]::IsMatch($RelativePath, $regex, $options)) { continue }
            $entryThresholds = Get-AdapterPropertyValue -Object $entry -Name 'thresholds'
            $entryScope = Get-AdapterPropertyValue -Object $entryThresholds -Name $scopeName
            $entryMetric = Get-AdapterPropertyValue -Object $entryScope -Name $Metric
            foreach ($level in @('report', 'warn', 'fail')) {
                if (Test-AdapterPropertyExists -Object $entryMetric -Name $level) {
                    $levels[$level] = Get-AdapterPropertyValue -Object $entryMetric -Name $level
                }
            }
        }
    }

    $minimum = $null
    foreach ($level in @('report', 'warn', 'fail')) {
        $value = $levels[$level]
        if ($null -eq $value) { continue }
        if ($null -eq $minimum -or $value -lt $minimum) { $minimum = $value }
    }
    return $minimum
}

function Get-AdapterMetricThresholdForFiles {
    param($Config, [string]$Metric, [string[]]$RelativeFiles)
    $minimum = $null
    foreach ($relative in $RelativeFiles) {
        $value = Get-AdapterEffectiveThreshold -Config $Config -Metric $Metric -RelativePath $relative
        if ($null -eq $value) { continue }
        if ($null -eq $minimum -or $value -lt $minimum) { $minimum = $value }
    }
    return $minimum
}

function Get-AdapterMetricTable {
    param($Adapter)
    $table = @{}
    $metrics = Get-AdapterPropertyValue -Object $Adapter -Name 'metrics'
    foreach ($name in @(Get-AdapterPropertyNames -Object $metrics)) {
        $table[$name] = Get-AdapterPropertyValue -Object $metrics -Name $name
    }
    return $table
}

function Get-AdapterMetricThresholdMax {
    # gt は T、gte は T+1 (負値にしない)。小数閾値は Floor して整数化する。
    param($MetricDefinition, $Threshold)
    $maximum = [int][math]::Floor([double]$Threshold)
    if ([string](Get-AdapterPropertyValue -Object $MetricDefinition -Name 'thresholdSemantics') -eq 'gte') {
        $maximum = $maximum + 1
    }
    if ($maximum -lt 0) { $maximum = 0 }
    return $maximum
}

function Build-AdapterThresholdArguments {
    <#
    .SYNOPSIS
      {thresholdArgs} を展開する。golangci の {tempConfig} 用設定は TempEntries に分離する。
    .OUTPUTS
      PSCustomObject: Arguments (string[]), TempEntries (hashtable section -> hashtable setting -> value)
    #>
    param($Adapter, [string[]]$Metrics, $Config, [string[]]$RelativeFiles, [bool]$UseTempConfig)

    $arguments = New-Object System.Collections.Generic.List[string]
    $tempEntries = @{}
    $metricTable = Get-AdapterMetricTable -Adapter $Adapter

    foreach ($metricName in @($Metrics | Sort-Object)) {
        $metric = $metricTable[$metricName]
        if ($null -eq $metric) { continue }
        if (-not [bool](Get-AdapterPropertyValue -Object $metric -Name 'canEnforce')) { continue }
        $template = [string](Get-AdapterPropertyValue -Object $metric -Name 'thresholdArg')
        if ([string]::IsNullOrWhiteSpace($template)) { continue }
        $threshold = Get-AdapterMetricThresholdForFiles -Config $Config -Metric $metricName -RelativeFiles $RelativeFiles
        if ($null -eq $threshold) { continue }
        $maximum = Get-AdapterMetricThresholdMax -MetricDefinition $metric -Threshold $threshold

        $separator = $template.IndexOf('|')
        if ($separator -ge 0) {
            $argumentPart = $template.Substring(0, $separator)
            $keyPart = $template.Substring($separator + 1)
        } else {
            $argumentPart = $template
            $keyPart = $null
        }

        if ($UseTempConfig -and $argumentPart -eq '--config' -and $keyPart) {
            $expanded = $keyPart.Replace('{max}', [string]$maximum)
            $dot = $expanded.IndexOf('.')
            if ($dot -gt 0) {
                $section = $expanded.Substring(0, $dot)
                $setting = $expanded.Substring($dot + 1)
                if ($setting.IndexOf('=') -ge 0) {
                    $pair = $setting.Split([char[]]@('='), 2)
                    $setting = $pair[0]
                    $value = $pair[1]
                } else {
                    $value = $maximum
                }
                if (-not $tempEntries.ContainsKey($section)) { $tempEntries[$section] = @{} }
                $tempEntries[$section][$setting] = $value
            }
            continue
        }

        if ($keyPart) {
            $arguments.Add($argumentPart)
            $arguments.Add($keyPart.Replace('{max}', [string]$maximum))
        } else {
            $arguments.Add($argumentPart.Replace('{max}', [string]$maximum))
        }
    }

    return [pscustomobject]@{
        Arguments   = $arguments.ToArray()
        TempEntries = $tempEntries
    }
}

function Write-AdapterTempConfig {
    # golangci-lint 用の一時 YAML を $env:TEMP 配下に作る。
    param([hashtable]$Entries)
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add('linters-settings:')
    foreach ($section in @($Entries.Keys | Sort-Object)) {
        $lines.Add(('  {0}:' -f $section))
        foreach ($setting in @($Entries[$section].Keys | Sort-Object)) {
            $lines.Add(('    {0}: {1}' -f $setting, $Entries[$section][$setting]))
        }
    }
    if ($Entries.Count -eq 0) { $lines.Add('  {}') }
    $path = Join-Path ([System.IO.Path]::GetTempPath()) ('complexity-golangci-' + [Guid]::NewGuid().ToString('N') + '.yml')
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($path, (($lines -join "`n") + "`n"), $encoding)
    return $path
}

function Expand-AdapterArguments {
    param(
        [string[]]$Template,
        [string[]]$Files,
        [string]$Rules,
        [string[]]$ThresholdArguments,
        [string]$TempConfigPath
    )
    $result = New-Object System.Collections.Generic.List[string]
    foreach ($token in @($Template)) {
        switch ($token) {
            '{paths}' {
                foreach ($file in @($Files)) { $result.Add($file) }
            }
            '{rules}' {
                if (-not [string]::IsNullOrWhiteSpace($Rules)) { $result.Add($Rules) }
            }
            '{thresholdArgs}' {
                foreach ($argument in @($ThresholdArguments)) { $result.Add($argument) }
            }
            '{tempConfig}' {
                if (-not [string]::IsNullOrWhiteSpace($TempConfigPath)) { $result.Add($TempConfigPath) }
            }
            default { $result.Add($token) }
        }
    }
    return $result.ToArray()
}

# --- 解析 ---

function ConvertTo-AdapterDisplayPath {
    param([string]$File, [string]$Root)
    if ([string]::IsNullOrWhiteSpace($File)) { return '' }
    if ([System.IO.Path]::IsPathRooted($File)) {
        try {
            return (Get-RelativePathNormalized -Root $Root -Path $File)
        } catch {
            return ($File.Replace('\', '/'))
        }
    }
    $normalized = $File.Replace('\', '/')
    while ($normalized.StartsWith('./')) { $normalized = $normalized.Substring(2) }
    return $normalized
}

function Get-AdapterLanguageForFile {
    param([string]$File, $Adapter)
    $extension = [System.IO.Path]::GetExtension($File).ToLowerInvariant()
    if ($script:AdapterExtensionLanguage.ContainsKey($extension)) { return $script:AdapterExtensionLanguage[$extension] }
    $languages = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $Adapter -Name 'languages'))
    if ($languages.Count -gt 0) { return $languages[0] }
    return ''
}

function New-AdapterRawFinding {
    param($Adapter, [string]$File, [int]$Line, [string]$Function, [string]$Metric, $Value, [string]$Root, [string]$Note)
    return [pscustomobject]@{
        File       = ConvertTo-AdapterDisplayPath -File $File -Root $Root
        Line       = [int]$Line
        Function   = [string]$Function
        Metric     = [string]$Metric
        Value      = $Value
        Tool       = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'id')
        Language   = Get-AdapterLanguageForFile -File $File -Adapter $Adapter
        Confidence = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'confidence')
        Note       = $Note
    }
}

function Get-AdapterPatternValue {
    param([string]$Pattern, [string]$Text)
    if ([string]::IsNullOrWhiteSpace($Pattern) -or [string]::IsNullOrEmpty($Text)) { return $null }
    $match = [regex]::Match($Text, $Pattern)
    if (-not $match.Success) { return $null }
    if ($match.Groups.Count -gt 1) {
        $parsed = 0
        if ([int]::TryParse($match.Groups[1].Value, [ref]$parsed)) { return $parsed }
    }
    return $null
}

function Get-AdapterPatternText {
    param([string]$Pattern, [string]$Text)
    if ([string]::IsNullOrWhiteSpace($Pattern) -or [string]::IsNullOrEmpty($Text)) { return '' }
    $match = [regex]::Match($Text, $Pattern)
    if (-not $match.Success) { return '' }
    if ($match.Groups.Count -gt 1) { return [string]$match.Groups[1].Value }
    return ''
}

function Find-AdapterMetricName {
    # rule の一致 -> valuePattern の一致 の順で指標を決める。
    param($Adapter, $MetricTable, [string]$RuleId, [string]$Message)
    foreach ($metricName in @($MetricTable.Keys | Sort-Object)) {
        $metric = $MetricTable[$metricName]
        $rule = [string](Get-AdapterPropertyValue -Object $metric -Name 'rule')
        if (-not [string]::IsNullOrWhiteSpace($rule)) {
            if (-not [string]::IsNullOrWhiteSpace($RuleId)) {
                if ($RuleId -ieq $rule -or $RuleId.EndsWith($rule, [System.StringComparison]::OrdinalIgnoreCase)) {
                    return $metricName
                }
            }
            # clippy::too_many_arguments のような接頭辞付き rule は最後のセグメントを語単位で照合する
            $ruleWords = $rule
            if ($ruleWords.Contains('::')) { $ruleWords = $ruleWords.Substring($ruleWords.LastIndexOf('::') + 2) }
            $words = @($ruleWords.Split([char[]]@(':', '_')) | Where-Object { $_ })
            if ($words.Count -gt 0) {
                $all = $true
                foreach ($word in $words) {
                    if ($Message.IndexOf($word, [System.StringComparison]::OrdinalIgnoreCase) -lt 0) { $all = $false; break }
                }
                if ($all) { return $metricName }
            }
        }
    }
    foreach ($metricName in @($MetricTable.Keys | Sort-Object)) {
        $metric = $MetricTable[$metricName]
        $pattern = [string](Get-AdapterPropertyValue -Object $metric -Name 'valuePattern')
        if (-not [string]::IsNullOrWhiteSpace($pattern) -and [regex]::IsMatch($Message, $pattern)) {
            return $metricName
        }
    }
    return $null
}

function ConvertFrom-JsonAdapterText {
    param([string]$Text, [string]$Shape)
    if ([string]::IsNullOrWhiteSpace($Text)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_ADAPTER_OUTPUT_INVALID' -Message ("Adapter output is empty for shape '{0}'." -f $Shape))
    }
    try {
        return (ConvertFrom-Json -InputObject $Text -ErrorAction Stop)
    } catch {
        throw (New-ComplexityError -Code 'COMPLEXITY_ADAPTER_OUTPUT_INVALID' -Message ("Failed to parse adapter output as JSON (shape '{0}')." -f $Shape))
    }
}

function ConvertFrom-AdapterOutput {
    <#
    .SYNOPSIS
      outputShape 別にツール出力を RawFinding[] へ正規化する。
    .DESCRIPTION
      ruff-json / eslint-json / biome-json / golangci-json / clippy-text /
      powershell-heuristic。解析不能は COMPLEXITY_ADAPTER_OUTPUT_INVALID。
      値が取れない場合は Value=$null と Note='value-unavailable'。
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Shape,
        [Parameter(Mandatory)][AllowEmptyString()][string]$Text,
        [Parameter(Mandatory)]$Adapter,
        [Parameter(Mandatory)][string]$Root
    )

    $metricTable = Get-AdapterMetricTable -Adapter $Adapter
    $findings = New-Object System.Collections.Generic.List[object]

    switch ($Shape) {
        'ruff-json' {
            $data = ConvertFrom-JsonAdapterText -Text $Text -Shape $Shape
            foreach ($item in @($data)) {
                if ($null -eq $item) { continue }
                $message = [string](Get-AdapterPropertyValue -Object $item -Name 'message')
                $code = [string](Get-AdapterPropertyValue -Object $item -Name 'code')
                $metricName = Find-AdapterMetricName -Adapter $Adapter -MetricTable $metricTable -RuleId $code -Message $message
                if (-not $metricName) { continue }
                $metric = $metricTable[$metricName]
                $location = Get-AdapterPropertyValue -Object $item -Name 'location'
                $line = [int](Get-AdapterPropertyValue -Object $location -Name 'row')
                $file = [string](Get-AdapterPropertyValue -Object $item -Name 'filename')
                $value = Get-AdapterPatternValue -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'valuePattern')) -Text $message
                $functionName = Get-AdapterPatternText -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'functionPattern')) -Text $message
                $note = $null
                if ($null -eq $value) { $note = 'value-unavailable' }
                $findings.Add((New-AdapterRawFinding -Adapter $Adapter -File $file -Line $line -Function $functionName -Metric $metricName -Value $value -Root $Root -Note $note))
            }
        }
        'eslint-json' {
            $data = ConvertFrom-JsonAdapterText -Text $Text -Shape $Shape
            foreach ($fileEntry in @($data)) {
                if ($null -eq $fileEntry) { continue }
                $file = [string](Get-AdapterPropertyValue -Object $fileEntry -Name 'filePath')
                foreach ($messageEntry in @(Get-AdapterPropertyValue -Object $fileEntry -Name 'messages')) {
                    if ($null -eq $messageEntry) { continue }
                    $message = [string](Get-AdapterPropertyValue -Object $messageEntry -Name 'message')
                    $ruleId = [string](Get-AdapterPropertyValue -Object $messageEntry -Name 'ruleId')
                    $metricName = Find-AdapterMetricName -Adapter $Adapter -MetricTable $metricTable -RuleId $ruleId -Message $message
                    if (-not $metricName) { continue }
                    $metric = $metricTable[$metricName]
                    $line = [int](Get-AdapterPropertyValue -Object $messageEntry -Name 'line')
                    $value = Get-AdapterPatternValue -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'valuePattern')) -Text $message
                    $functionName = Get-AdapterPatternText -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'functionPattern')) -Text $message
                    $note = $null
                    if ($null -eq $value) { $note = 'value-unavailable' }
                    $findings.Add((New-AdapterRawFinding -Adapter $Adapter -File $file -Line $line -Function $functionName -Metric $metricName -Value $value -Root $Root -Note $note))
                }
            }
        }
        'biome-json' {
            $data = ConvertFrom-JsonAdapterText -Text $Text -Shape $Shape
            foreach ($diagnostic in @(Get-AdapterPropertyValue -Object $data -Name 'diagnostics')) {
                if ($null -eq $diagnostic) { continue }
                $message = [string](Get-AdapterPropertyValue -Object $diagnostic -Name 'message')
                $category = [string](Get-AdapterPropertyValue -Object $diagnostic -Name 'category')
                $metricName = Find-AdapterMetricName -Adapter $Adapter -MetricTable $metricTable -RuleId $category -Message $message
                if (-not $metricName) { continue }
                $metric = $metricTable[$metricName]
                $location = Get-AdapterPropertyValue -Object $diagnostic -Name 'location'
                $path = Get-AdapterPropertyValue -Object $location -Name 'path'
                $file = [string](Get-AdapterPropertyValue -Object $path -Name 'file')
                $line = 0
                $span = Get-AdapterPropertyValue -Object $location -Name 'span'
                $spanStart = Get-AdapterPropertyValue -Object $span -Name 'start'
                if ($null -ne $spanStart) { $line = [int](Get-AdapterPropertyValue -Object $spanStart -Name 'line') }
                if ($line -le 0) {
                    $start = Get-AdapterPropertyValue -Object $location -Name 'start'
                    $line = [int](Get-AdapterPropertyValue -Object $start -Name 'line')
                }
                if ($line -le 0) { $line = [int](Get-AdapterPropertyValue -Object $location -Name 'spanLineStart') }
                $value = Get-AdapterPatternValue -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'valuePattern')) -Text $message
                $functionName = Get-AdapterPatternText -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'functionPattern')) -Text $message
                $note = $null
                if ($null -eq $value) { $note = 'value-unavailable' }
                $findings.Add((New-AdapterRawFinding -Adapter $Adapter -File $file -Line $line -Function $functionName -Metric $metricName -Value $value -Root $Root -Note $note))
            }
        }
        'golangci-json' {
            $data = ConvertFrom-JsonAdapterText -Text $Text -Shape $Shape
            foreach ($issue in @(Get-AdapterPropertyValue -Object $data -Name 'Issues')) {
                if ($null -eq $issue) { continue }
                $message = [string](Get-AdapterPropertyValue -Object $issue -Name 'Text')
                $linter = [string](Get-AdapterPropertyValue -Object $issue -Name 'FromLinter')
                $metricName = Find-AdapterMetricName -Adapter $Adapter -MetricTable $metricTable -RuleId $linter -Message $message
                if (-not $metricName) { continue }
                $metric = $metricTable[$metricName]
                $position = Get-AdapterPropertyValue -Object $issue -Name 'Pos'
                $file = [string](Get-AdapterPropertyValue -Object $position -Name 'Filename')
                $line = [int](Get-AdapterPropertyValue -Object $position -Name 'Line')
                $value = Get-AdapterPatternValue -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'valuePattern')) -Text $message
                $functionName = Get-AdapterPatternText -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'functionPattern')) -Text $message
                $note = $null
                if ($null -eq $value) { $note = 'value-unavailable' }
                $findings.Add((New-AdapterRawFinding -Adapter $Adapter -File $file -Line $line -Function $functionName -Metric $metricName -Value $value -Root $Root -Note $note))
            }
        }
        'clippy-text' {
            if ([string]::IsNullOrWhiteSpace($Text)) {
                throw (New-ComplexityError -Code 'COMPLEXITY_ADAPTER_OUTPUT_INVALID' -Message 'Adapter output is empty for clippy-text.')
            }
            $lines = $Text -split "`r?`n"
            $pendingMessage = $null
            for ($i = 0; $i -lt $lines.Length; $i++) {
                $line = $lines[$i]
                if ($line -match '^\s*(warning|error)(\[.*\])?:\s*(.*)$') {
                    $pendingMessage = $matches[3]
                    continue
                }
                if ($line -match '^\s*-->\s*(.+?):(\d+)(?::(\d+))?\s*$') {
                    $file = $matches[1]
                    $lineNumber = [int]$matches[2]
                    $message = ''
                    if ($null -ne $pendingMessage) { $message = $pendingMessage }
                    $pendingMessage = $null
                    $metricName = Find-AdapterMetricName -Adapter $Adapter -MetricTable $metricTable -RuleId '' -Message $message
                    if (-not $metricName) { continue }
                    $metric = $metricTable[$metricName]
                    # 次のソース行 (12 | fn handle(...)) から関数名を取る
                    $functionName = ''
                    for ($j = $i + 1; $j -lt [Math]::Min($i + 4, $lines.Length); $j++) {
                        if ($lines[$j] -match '^\s*\d+\s*\|\s*(.+)$') {
                            $source = $matches[1]
                            $fnMatch = [regex]::Match($source, 'fn\s+([A-Za-z0-9_]+)')
                            if ($fnMatch.Success) { $functionName = $fnMatch.Groups[1].Value }
                            break
                        }
                    }
                    $value = Get-AdapterPatternValue -Pattern ([string](Get-AdapterPropertyValue -Object $metric -Name 'valuePattern')) -Text $message
                    $note = $null
                    if ($null -eq $value) { $note = 'value-unavailable' }
                    $findings.Add((New-AdapterRawFinding -Adapter $Adapter -File $file -Line $lineNumber -Function $functionName -Metric $metricName -Value $value -Root $Root -Note $note))
                }
            }
        }
        'powershell-heuristic' {
            $data = ConvertFrom-JsonAdapterText -Text $Text -Shape $Shape
            foreach ($item in @($data)) {
                if ($null -eq $item) { continue }
                $file = [string](Get-AdapterPropertyValue -Object $item -Name 'File')
                $line = [int](Get-AdapterPropertyValue -Object $item -Name 'Line')
                $functionName = [string](Get-AdapterPropertyValue -Object $item -Name 'Function')
                $metricName = [string](Get-AdapterPropertyValue -Object $item -Name 'Metric')
                $value = Get-AdapterPropertyValue -Object $item -Name 'Value'
                $note = [string](Get-AdapterPropertyValue -Object $item -Name 'Note')
                if ([string]::IsNullOrEmpty($note)) { $note = $null }
                $findings.Add((New-AdapterRawFinding -Adapter $Adapter -File $file -Line $line -Function $functionName -Metric $metricName -Value $value -Root $Root -Note $note))
            }
        }
        default {
            throw (New-ComplexityError -Code 'COMPLEXITY_ADAPTER_OUTPUT_INVALID' -Message ("Unsupported output shape: '{0}'." -f $Shape))
        }
    }

    $sorted = @($findings | Sort-Object -Property File, Line, Metric, Function)
    return $sorted
}

# --- バージョン・意味論 ---

function Get-AdapterToolVersion {
    param([string]$CommandPath, [string]$Root, [int]$TimeoutSeconds)
    if ([string]::IsNullOrWhiteSpace($CommandPath)) { return $null }
    $timeoutMs = 30000
    if ($TimeoutSeconds -gt 0 -and $TimeoutSeconds -lt 30) { $timeoutMs = $TimeoutSeconds * 1000 }
    $result = Invoke-AdapterProcess -FilePath $CommandPath -Arguments @('--version') -WorkingDirectory $Root -TimeoutMs $timeoutMs -MaxOutputBytes 65536
    $text = $result.StdOut
    if ([string]::IsNullOrWhiteSpace($text)) { $text = $result.StdErr }
    if ([string]::IsNullOrWhiteSpace($text)) { return $null }
    $first = @($text -split "`r?`n" | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -First 1)
    if ($first.Count -eq 0) { return $null }
    $version = ([string]$first[0]).Trim()
    # stderr 由来の文字列が version に入る場合があるため、先頭 200 文字に切り詰める（秘密情報の混入経路を狭める）。
    if ($version.Length -gt 200) { $version = $version.Substring(0, 200) }
    return $version
}

function Get-AdapterMajorMinor {
    param([string]$Version)
    if ([string]::IsNullOrWhiteSpace($Version)) { return $null }
    $match = [regex]::Match($Version, '(\d+)\.(\d+)')
    if (-not $match.Success) { return $null }
    return ('{0}.{1}' -f $match.Groups[1].Value, $match.Groups[2].Value)
}

function Get-AdapterSemanticsVerified {
    # metrics.verified の記録があり、検出版の major.minor が一致するときだけ true。
    param($Adapter, [string]$Version)
    $metricTable = Get-AdapterMetricTable -Adapter $Adapter
    $detected = Get-AdapterMajorMinor -Version $Version
    if ($null -eq $detected) { return $false }
    $found = $false
    foreach ($metricName in @($metricTable.Keys | Sort-Object)) {
        $verified = [string](Get-AdapterPropertyValue -Object $metricTable[$metricName] -Name 'verified')
        if ([string]::IsNullOrWhiteSpace($verified)) { continue }
        $recorded = Get-AdapterMajorMinor -Version $verified
        if ($null -eq $recorded) { continue }
        $found = $true
        if ($recorded -ne $detected) { return $false }
    }
    return $found
}

# --- 本体 ---

function Get-AdapterOrderedForLanguage {
    # prefer 順 -> 残りは priority, id 順。
    param($Adapters, [string]$Language, $Config)
    $matching = @($Adapters | Where-Object {
        $languages = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $_ -Name 'languages'))
        $languages -contains $Language
    })
    $ordered = New-Object System.Collections.Generic.List[object]
    $prefer = Get-AdapterConfigValue -Config $Config -Name 'AdaptersPrefer'
    $ids = @()
    if ($null -ne $prefer) {
        if ($prefer -is [System.Collections.IDictionary]) {
            foreach ($key in $prefer.Keys) {
                if ([string]$key -ieq $Language) { $ids = @($prefer[$key]); break }
            }
        } else {
            $prop = $prefer.PSObject.Properties[$Language]
            if ($null -ne $prop) { $ids = @($prop.Value) }
        }
    }
    foreach ($id in $ids) {
        foreach ($adapter in $matching) {
            if ([string](Get-AdapterPropertyValue -Object $adapter -Name 'id') -eq [string]$id -and -not $ordered.Contains($adapter)) {
                $ordered.Add($adapter)
            }
        }
    }
    $rest = @($matching | Sort-Object -Property @{ Expression = { [double](Get-AdapterPropertyValue -Object $_ -Name 'priority') } }, @{ Expression = { [string](Get-AdapterPropertyValue -Object $_ -Name 'id') } })
    foreach ($adapter in $rest) {
        if (-not $ordered.Contains($adapter)) { $ordered.Add($adapter) }
    }
    return $ordered.ToArray()
}

function Group-AdapterFilesByLanguage {
    param([string[]]$Files)
    $groups = @{}
    foreach ($file in @($Files)) {
        if ([string]::IsNullOrWhiteSpace($file)) { continue }
        $extension = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
        if (-not $script:AdapterExtensionLanguage.ContainsKey($extension)) { continue }
        $language = $script:AdapterExtensionLanguage[$extension]
        if (-not $groups.ContainsKey($language)) {
            $groups[$language] = New-Object System.Collections.Generic.List[string]
        }
        if (-not $groups[$language].Contains($file)) { $groups[$language].Add($file) }
    }
    return $groups
}

function New-AdapterToolResult {
    param($Adapter, [string]$Language, [string]$Status, $Version, [string[]]$Metrics, $ReasonCode, [bool]$SemanticsVerified, [bool]$OutputTruncated)
    return [pscustomobject]@{
        Language           = $Language
        Tool               = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'id')
        Status             = $Status
        Version            = $Version
        Metrics            = @($Metrics)
        ReasonCode         = $ReasonCode
        Confidence         = [string](Get-AdapterPropertyValue -Object $Adapter -Name 'confidence')
        SemanticsVerified  = [bool]$SemanticsVerified
        OutputTruncated    = [bool]$OutputTruncated
    }
}

function Invoke-ComplexityAdapters {
    <#
    .SYNOPSIS
      linters.json の定義に従ってツールを検出・実行し、RawFinding と ToolResult を返す。
    .DESCRIPTION
      言語×指標ごとに prefer 順で最上位の 1 本だけを採用する (二重計上なし)。
      タイムアウト・有界出力・ツリー kill・引数配列で実行する。
      opaque は実行しない (skipped + cannot-enforce-threshold)。
      ToolResult.Status は used / report-only / skipped / error。
    .OUTPUTS
      PSCustomObject: Tools (ToolResult[]), Findings (RawFinding[])
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]$Definitions,
        [Parameter(Mandatory)][AllowEmptyCollection()][string[]]$Files,
        [Parameter(Mandatory)][AllowNull()]$Config,
        [Parameter(Mandatory)][string]$Root,
        [int]$TimeoutSeconds = 120,
        [int]$MaxOutputBytes = 10485760
    )

    if ($TimeoutSeconds -lt 1) { $TimeoutSeconds = 1 }
    if ($MaxOutputBytes -lt 1) { $MaxOutputBytes = 1 }

    $rootFull = Resolve-ContainedPath -Root $Root -Path '.'
    $rootFull = $rootFull.TrimEnd([char[]]@([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar))
    if ($rootFull -match '^[A-Za-z]:$') { $rootFull = $rootFull + [System.IO.Path]::DirectorySeparatorChar }

    $adapters = @($Definitions)
    $configuredMetrics = @(Get-AdapterConfiguredMetricNames -Config $Config)
    $groups = Group-AdapterFilesByLanguage -Files $Files
    $toolResults = New-Object System.Collections.Generic.List[object]
    $allFindings = New-Object System.Collections.Generic.List[object]
    $versionCache = @{}

    foreach ($language in @($groups.Keys | Sort-Object)) {
        $languageFiles = $groups[$language].ToArray()
        $relativeFiles = @($languageFiles | ForEach-Object { Get-RelativePathNormalized -Root $rootFull -Path $_ })
        $ordered = @(Get-AdapterOrderedForLanguage -Adapters $adapters -Language $language -Config $Config)
        if ($ordered.Count -eq 0) { continue }

        $assignments = @{}
        $detections = @{}
        $firstFailure = $null
        $opaqueReported = $false

        foreach ($adapter in $ordered) {
            $detection = Test-AdapterDetection -Adapter $adapter -Root $rootFull
            $detections[[string](Get-AdapterPropertyValue -Object $adapter -Name 'id')] = $detection
            $kind = [string](Get-AdapterPropertyValue -Object $adapter -Name 'kind')

            if ($kind -eq 'opaque') {
                if (-not $opaqueReported -and ($detection.Available -or $detection.ConfigFile)) {
                    $toolResults.Add((New-AdapterToolResult -Adapter $adapter -Language $language -Status 'skipped' -Version $null -Metrics @() -ReasonCode 'cannot-enforce-threshold' -SemanticsVerified $false -OutputTruncated $false))
                    $opaqueReported = $true
                }
                continue
            }
            if (-not $detection.Available) {
                if ($null -eq $firstFailure) { $firstFailure = [pscustomobject]@{ Adapter = $adapter; Detection = $detection } }
                continue
            }

            $metricTable = Get-AdapterMetricTable -Adapter $adapter
            foreach ($metricName in @($metricTable.Keys | Sort-Object)) {
                if (($configuredMetrics -contains $metricName) -and -not $assignments.ContainsKey($metricName)) {
                    $assignments[$metricName] = [string](Get-AdapterPropertyValue -Object $adapter -Name 'id')
                }
            }
        }

        $metricsByAdapter = @{}
        foreach ($metricName in @($assignments.Keys | Sort-Object)) {
            $adapterId = $assignments[$metricName]
            if (-not $metricsByAdapter.ContainsKey($adapterId)) {
                $metricsByAdapter[$adapterId] = New-Object System.Collections.Generic.List[string]
            }
            $metricsByAdapter[$adapterId].Add($metricName)
        }

        if ($metricsByAdapter.Count -eq 0 -and $null -ne $firstFailure) {
            $failedAdapter = $firstFailure.Adapter
            $toolResults.Add((New-AdapterToolResult -Adapter $failedAdapter -Language $language -Status 'skipped' -Version $null -Metrics @() -ReasonCode $firstFailure.Detection.Reason -SemanticsVerified $false -OutputTruncated $false))
            continue
        }

        foreach ($adapter in $ordered) {
            $adapterId = [string](Get-AdapterPropertyValue -Object $adapter -Name 'id')
            if (-not $metricsByAdapter.ContainsKey($adapterId)) { continue }
            $assignedMetrics = @($metricsByAdapter[$adapterId] | Sort-Object)
            $detection = $detections[$adapterId]
            $kind = [string](Get-AdapterPropertyValue -Object $adapter -Name 'kind')

            if ($kind -eq 'heuristic') {
                $heuristicCommand = Get-Command -Name 'Measure-PowerShellComplexity' -ErrorAction SilentlyContinue
                if ($null -eq $heuristicCommand) {
                    $toolResults.Add((New-AdapterToolResult -Adapter $adapter -Language $language -Status 'skipped' -Version $null -Metrics @() -ReasonCode 'not-installed' -SemanticsVerified $false -OutputTruncated $false))
                    continue
                }
                $heuristicFindings = @(Measure-PowerShellComplexity -Path $languageFiles)
                foreach ($finding in $heuristicFindings) {
                    $allFindings.Add((New-AdapterRawFinding -Adapter $adapter -File ([string]$finding.File) -Line ([int]$finding.Line) -Function ([string]$finding.Function) -Metric ([string]$finding.Metric) -Value $finding.Value -Root $rootFull -Note ([string]$finding.Note)))
                }
                $producedMetrics = @($heuristicFindings | ForEach-Object { [string]$_.Metric } | Sort-Object -Unique)
                $toolResults.Add((New-AdapterToolResult -Adapter $adapter -Language $language -Status 'report-only' -Version $null -Metrics $producedMetrics -ReasonCode 'cannot-enforce-threshold' -SemanticsVerified $false -OutputTruncated $false))
                continue
            }

            $invokeInfo = Get-AdapterPropertyValue -Object $adapter -Name 'invoke'
            $invokeCommand = [string](Get-AdapterPropertyValue -Object $invokeInfo -Name 'command')
            $commandPath = Resolve-AdapterCommandPath -Command $invokeCommand -Root $rootFull
            if (-not $commandPath -and $detection.CommandPath) {
                $baseName = [System.IO.Path]::GetFileNameWithoutExtension($detection.CommandPath)
                if ($baseName -ieq $invokeCommand) { $commandPath = $detection.CommandPath }
            }
            if (-not $commandPath) {
                $toolResults.Add((New-AdapterToolResult -Adapter $adapter -Language $language -Status 'skipped' -Version $null -Metrics @() -ReasonCode 'not-installed' -SemanticsVerified $false -OutputTruncated $false))
                continue
            }

            $version = $null
            if ($versionCache.ContainsKey($commandPath)) {
                $version = $versionCache[$commandPath]
            } else {
                $version = Get-AdapterToolVersion -CommandPath $commandPath -Root $rootFull -TimeoutSeconds $TimeoutSeconds
                $versionCache[$commandPath] = $version
            }
            $semanticsVerified = Get-AdapterSemanticsVerified -Adapter $adapter -Version $version

            $template = @(Get-AdapterStringArray (Get-AdapterPropertyValue -Object $invokeInfo -Name 'args'))
            $pathMode = [string](Get-AdapterPropertyValue -Object $invokeInfo -Name 'pathMode')
            $maxFiles = [int](Get-AdapterPropertyValue -Object $invokeInfo -Name 'maxFilesPerRun')
            $usesTempConfig = $template -contains '{tempConfig}'
            $projectConfig = $detection.ConfigFile

            $useProjectConfig = ($usesTempConfig -and -not [string]::IsNullOrWhiteSpace([string]$projectConfig))
            $built = Build-AdapterThresholdArguments -Adapter $adapter -Metrics $assignedMetrics -Config $Config -RelativeFiles $relativeFiles -UseTempConfig ($usesTempConfig -and -not $useProjectConfig)
            $thresholdArguments = @($built.Arguments)
            $tempConfigPath = $null
            if ($usesTempConfig) {
                if ($useProjectConfig) {
                    $tempConfigPath = [string]$projectConfig
                } else {
                    $tempConfigPath = Write-AdapterTempConfig -Entries $built.TempEntries
                }
            }

            $enforcedMetrics = New-Object System.Collections.Generic.List[string]
            foreach ($metricName in $assignedMetrics) {
                $metric = (Get-AdapterMetricTable -Adapter $adapter)[$metricName]
                $thresholdArg = [string](Get-AdapterPropertyValue -Object $metric -Name 'thresholdArg')
                $threshold = Get-AdapterMetricThresholdForFiles -Config $Config -Metric $metricName -RelativeFiles $relativeFiles
                if (-not $useProjectConfig -and [bool](Get-AdapterPropertyValue -Object $metric -Name 'canEnforce') -and -not [string]::IsNullOrWhiteSpace($thresholdArg) -and $null -ne $threshold) {
                    $enforcedMetrics.Add($metricName)
                }
            }

            $rules = @()
            foreach ($metricName in $assignedMetrics) {
                $metric = (Get-AdapterMetricTable -Adapter $adapter)[$metricName]
                $rule = [string](Get-AdapterPropertyValue -Object $metric -Name 'rule')
                if (-not [string]::IsNullOrWhiteSpace($rule)) { $rules += $rule }
            }
            $rulesText = ($rules -join ',')

            $batches = @()
            if ($pathMode -eq 'files' -and ($template -contains '{paths}')) {
                for ($i = 0; $i -lt $languageFiles.Count; $i += $maxFiles) {
                    $end = [Math]::Min($i + $maxFiles - 1, $languageFiles.Count - 1)
                    $batches += , @($languageFiles[$i..$end])
                }
            } else {
                $batches += , @($languageFiles)
            }

            $adapterFindings = New-Object System.Collections.Generic.List[object]
            $errorReason = $null
            $outputTruncated = $false
            try {
                foreach ($batch in $batches) {
                    $paths = @($batch)
                    if ($pathMode -eq 'workspace') { $paths = @($rootFull) }
                    $expanded = Expand-AdapterArguments -Template $template -Files $paths -Rules $rulesText -ThresholdArguments $thresholdArguments -TempConfigPath $tempConfigPath
                    $processResult = Invoke-AdapterProcess -FilePath $commandPath -Arguments $expanded -WorkingDirectory $rootFull -TimeoutMs ($TimeoutSeconds * 1000) -MaxOutputBytes $MaxOutputBytes
                    if ($processResult.Truncated) { $outputTruncated = $true }
                    if ($processResult.TimedOut) { $errorReason = 'timeout'; break }
                    try {
                        $parsed = @(ConvertFrom-AdapterOutput -Shape ([string](Get-AdapterPropertyValue -Object $adapter -Name 'outputShape')) -Text ([string]$processResult.StdOut) -Adapter $adapter -Root $rootFull)
                    } catch {
                        if ($null -ne $processResult.ExitCode -and $processResult.ExitCode -ne 0) { $errorReason = 'exit-code' } else { $errorReason = 'parse-error' }
                        break
                    }
                    foreach ($finding in $parsed) { $adapterFindings.Add($finding) }
                    if ($null -ne $processResult.ExitCode -and $processResult.ExitCode -ne 0 -and $parsed.Count -eq 0) { $errorReason = 'exit-code'; break }
                }
            } finally {
                if ($usesTempConfig -and -not $useProjectConfig -and $tempConfigPath -and (Test-Path -LiteralPath $tempConfigPath)) {
                    Remove-Item -LiteralPath $tempConfigPath -Force -ErrorAction SilentlyContinue
                }
            }

            if ($null -ne $errorReason) {
                $toolResults.Add((New-AdapterToolResult -Adapter $adapter -Language $language -Status 'error' -Version $version -Metrics $assignedMetrics -ReasonCode $errorReason -SemanticsVerified $semanticsVerified -OutputTruncated $outputTruncated))
                continue
            }

            foreach ($finding in $adapterFindings) { $allFindings.Add($finding) }
            $status = 'report-only'
            $reasonCode = 'cannot-enforce-threshold'
            if ($enforcedMetrics.Count -gt 0) {
                $status = 'used'
                $reasonCode = $null
            }
            $toolResults.Add((New-AdapterToolResult -Adapter $adapter -Language $language -Status $status -Version $version -Metrics $assignedMetrics -ReasonCode $reasonCode -SemanticsVerified $semanticsVerified -OutputTruncated $outputTruncated))
        }
    }

    $sortedTools = @($toolResults | Sort-Object -Property Language, Tool)
    $sortedFindings = @($allFindings | Sort-Object -Property File, Line, Metric, Tool, Function)
    return [pscustomobject]@{
        Tools    = $sortedTools
        Findings = $sortedFindings
    }
}

Export-ModuleMember -Function Get-AdapterDefinitions, Invoke-ComplexityAdapters, ConvertFrom-AdapterOutput
