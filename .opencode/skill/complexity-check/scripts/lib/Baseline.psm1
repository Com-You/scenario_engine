# Baseline.psm1 - complexity-check のベースライン入出力・比較
# 利用者: measure-complexity.ps1 / Gate / Report / テスト
# 依存: Common.psm1, PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# 設計: docs/design/complexity-check.md「ベースライン」
# 注意:
#   - キーは「ルート相対 '/' パス + function (空は @L<line>) + metric + 出現順」。
#   - 書き込みは Root 内のみ (ルート外は COMPLEXITY_PATH_OUTSIDE_ROOT)。
#   - baseline 不在は Read-Baseline が $null を返し、呼び出し元が判断する。

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop

$script:BaselineSchema = 'complexity-baseline/v1'
$script:IsWindowsPlatform = ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT)

function Get-BaselineValue {
    # PSCustomObject / IDictionary のどちらでも大小無視で値を引く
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

function Get-BaselineFileKeyPart {
    # 同一性判定用のファイル部分 (Windows のみ大小無視)
    param([string]$File)
    if ($script:IsWindowsPlatform) { return $File.ToLowerInvariant() }
    return $File
}

function Get-BaselineRelativeFile {
    # 絶対・相対のどちらも Root 相対 '/' 区切りへ揃える
    param([string]$Root, [string]$File)
    if ([string]::IsNullOrWhiteSpace($File)) { return '' }
    return (Get-RelativePathNormalized -Root $Root -Path $File)
}

function Sort-BaselineItems {
    # SortKey で Ordinal 昇順に並べる (文化依存を避ける)
    param([object[]]$Items, [string]$PropertyName)
    if ($null -eq $Items -or $Items.Count -eq 0) { return ,@() }
    $arr = @($Items)
    $count = $arr.Count
    $keys = New-Object System.Collections.Generic.List[string]
    for ($i = 0; $i -lt $count; $i++) { [void]$keys.Add([string]$arr[$i].($PropertyName)) }
    for ($i = 1; $i -lt $count; $i++) {
        $currentKey = $keys[$i]
        $currentValue = $arr[$i]
        $j = $i - 1
        while ($j -ge 0 -and [System.StringComparer]::Ordinal.Compare($keys[$j], $currentKey) -gt 0) {
            $keys[$j + 1] = $keys[$j]
            $arr[$j + 1] = $arr[$j]
            $j--
        }
        $keys[$j + 1] = $currentKey
        $arr[$j + 1] = $currentValue
    }
    return ,$arr
}

function New-BaselineKeyEntries {
    <#
    .SYNOPSIS
      findings から baseline キー付きエントリを作る。
    .DESCRIPTION
      1) file|line|metric|tool|function で重複排除 (最大値)
      2) file (大小は OS 規則) / line / function / metric / tool で Ordinal ソート
      3) 同一 file + function + metric の出現順を末尾の番号にする
         関数名が空の場合は @L<line> を使う。
    .OUTPUTS
      PSCustomObject[]: Key, File, Function, Metric, Value, Level, Tool
    #>
    [CmdletBinding()]
    param(
        [AllowNull()][object[]]$Findings,
        [Parameter(Mandatory)][string]$Root
    )

    $merged = @{}
    foreach ($finding in @($Findings)) {
        if ($null -eq $finding) { continue }
        $file = Get-BaselineRelativeFile -Root $Root -File ([string](Get-BaselineValue $finding 'File'))
        if ([string]::IsNullOrWhiteSpace($file)) { continue }
        $line = [int](Get-BaselineValue $finding 'Line')
        $function = [string](Get-BaselineValue $finding 'Function')
        $metric = [string](Get-BaselineValue $finding 'Metric')
        if ([string]::IsNullOrWhiteSpace($metric)) { continue }
        $tool = [string](Get-BaselineValue $finding 'Tool')
        $value = Get-BaselineValue $finding 'Value'
        if ($null -eq $value) { $value = 0 }

        $identity = '{0}|{1}|{2}|{3}|{4}' -f (Get-BaselineFileKeyPart $file), $line, $metric, $tool, $function
        if (-not $merged.ContainsKey($identity) -or [double]$merged[$identity].Value -lt [double]$value) {
            $merged[$identity] = [pscustomobject]@{
                File     = $file
                Line     = $line
                Function = $function
                Metric   = $metric
                Value    = $value
                Level    = [string](Get-BaselineValue $finding 'Level')
                Tool     = $tool
            }
        }
    }

    $items = New-Object System.Collections.Generic.List[object]
    foreach ($entry in $merged.Values) {
        $functionPart = $entry.Function
        if ([string]::IsNullOrWhiteSpace($functionPart)) { $functionPart = '@L' + [string]$entry.Line }
        $sortKey = '{0}|{1:D10}|{2}|{3}|{4}' -f (Get-BaselineFileKeyPart $entry.File), [int]$entry.Line, $entry.Function, $entry.Metric, $entry.Tool
        $items.Add([pscustomobject]@{
                File         = $entry.File
                Function     = $entry.Function
                FunctionPart = $functionPart
                Metric       = $entry.Metric
                Value        = $entry.Value
                Level        = $entry.Level
                Tool         = $entry.Tool
                SortKey      = $sortKey
            })
    }

    $sorted = Sort-BaselineItems -Items $items.ToArray() -PropertyName 'SortKey'
    $counters = @{}
    $result = New-Object System.Collections.Generic.List[object]
    foreach ($item in @($sorted)) {
        $group = '{0}|{1}|{2}' -f (Get-BaselineFileKeyPart $item.File), $item.FunctionPart, $item.Metric
        $ordinal = 1
        if ($counters.ContainsKey($group)) { $ordinal = [int]$counters[$group] + 1 }
        $counters[$group] = $ordinal
        $key = '{0}|{1}|{2}|{3}' -f $item.File, $item.FunctionPart, $item.Metric, $ordinal
        $result.Add([pscustomobject]@{
                Key      = $key
                File     = $item.File
                Function = $item.Function
                Metric   = $item.Metric
                Value    = $item.Value
                Level    = $item.Level
                Tool     = $item.Tool
            })
    }
    return ,$result.ToArray()
}

function Read-Baseline {
    <#
    .SYNOPSIS
      baseline ファイルを読み込む。存在しなければ $null を返す。
    .DESCRIPTION
      ルート外パスは COMPLEXITY_PATH_OUTSIDE_ROOT。未知 schema と解析失敗は
      COMPLEXITY_BASELINE_INVALID。
    .OUTPUTS
      PSCustomObject (Schema, GeneratedAt, ConfigHash, Findings) または $null
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][Alias('BaselinePath')][string]$Path
    )
    $resolved = Resolve-ContainedPath -Root $Root -Path $Path
    if (-not [System.IO.File]::Exists($resolved)) { return $null }

    try {
        $object = Read-JsonFile -Path $resolved
    } catch {
        throw (New-ComplexityError -Code 'COMPLEXITY_BASELINE_INVALID' -Message ("Failed to read baseline '{0}': {1}" -f $resolved, $_.Exception.Message) -InnerException $_.Exception)
    }

    $schema = [string](Get-BaselineValue $object 'schema')
    if ($schema -ne $script:BaselineSchema) {
        throw (New-ComplexityError -Code 'COMPLEXITY_BASELINE_INVALID' -Message ("Unsupported baseline schema: '{0}' (expected {1})." -f $schema, $script:BaselineSchema))
    }

    $findings = @()
    $findingsValue = Get-BaselineValue $object 'findings'
    if ($null -ne $findingsValue) { $findings = @($findingsValue) }

    return [pscustomobject]@{
        Schema      = $schema
        GeneratedAt = [string](Get-BaselineValue $object 'generatedAt')
        ConfigHash  = [string](Get-BaselineValue $object 'configHash')
        Findings    = @($findings)
    }
}

function Get-ComplexityConfigHash {
    <#
    .SYNOPSIS
      実効閾値 (Config.Thresholds) の決定的 sha256 を返す。
    #>
    [CmdletBinding()]
    param($Config)
    $thresholds = Get-BaselineValue $Config 'Thresholds'
    if ($null -eq $thresholds) { $thresholds = @{} }
    $json = ConvertTo-JsonDeterministic -InputObject $thresholds
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
        $hash = $sha.ComputeHash($bytes)
        return (([System.BitConverter]::ToString($hash)) -replace '-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Write-Baseline {
    <#
    .SYNOPSIS
      baseline を決定的な JSON として書き出す。
    .DESCRIPTION
      - schema は complexity-baseline/v1。
      - -Merge -ScopeFiles 指定時は、対象ファイルのキーだけを現在の findings で
        置換し、他ファイルのキーは保持する (部分更新)。
      - ScopeFiles が空の -Merge は全置換と同じ。
      - 書き込み先は Root 内のみ。
    .OUTPUTS
      書き出した baseline (Read-Baseline と同じ形)
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][Alias('BaselinePath')][string]$Path,
        [Parameter(Mandatory)][AllowEmptyCollection()][object[]]$Findings,
        [string]$ConfigHash,
        $Config,
        [switch]$Merge,
        [string[]]$ScopeFiles = @(),
        [string]$GeneratedAt
    )

    $resolved = Resolve-ContainedPath -Root $Root -Path $Path -ForWrite

    if ([string]::IsNullOrWhiteSpace($GeneratedAt)) {
        $GeneratedAt = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    }
    if ([string]::IsNullOrWhiteSpace($ConfigHash) -and $null -ne $Config) {
        $ConfigHash = Get-ComplexityConfigHash -Config $Config
    }

    $entries = New-BaselineKeyEntries -Findings $Findings -Root $Root

    $scopeList = @($ScopeFiles)
    if ($Merge -and $scopeList.Count -gt 0) {
        $scopeKeys = @{}
        foreach ($scopeFile in $scopeList) {
            $relative = Get-BaselineRelativeFile -Root $Root -File ([string]$scopeFile)
            $scopeKeys[(Get-BaselineFileKeyPart $relative)] = $true
        }
        $existing = Read-Baseline -Root $Root -Path $resolved
        if ($null -ne $existing) {
            $kept = New-Object System.Collections.Generic.List[object]
            foreach ($existingFinding in @($existing.Findings)) {
                if ($null -eq $existingFinding) { continue }
                $file = [string](Get-BaselineValue $existingFinding 'file')
                if (-not $scopeKeys.ContainsKey((Get-BaselineFileKeyPart $file))) {
                    $kept.Add($existingFinding)
                }
            }
            foreach ($entry in @($entries)) { $kept.Add($entry) }
            $entries = $kept.ToArray()
        }
    }

    $entries = Sort-BaselineItems -Items @($entries) -PropertyName 'Key'

    $baseline = [pscustomobject]@{
        schema      = $script:BaselineSchema
        generatedAt = $GeneratedAt
        configHash  = $ConfigHash
        findings    = @($entries)
    }

    $directory = [System.IO.Path]::GetDirectoryName($resolved)
    if (-not [string]::IsNullOrWhiteSpace($directory) -and -not [System.IO.Directory]::Exists($directory)) {
        [System.IO.Directory]::CreateDirectory($directory) | Out-Null
    }
    Write-JsonFileDeterministic -Path $resolved -InputObject $baseline
    return (Read-Baseline -Root $Root -Path $resolved)
}

function Compare-Baseline {
    <#
    .SYNOPSIS
      現在の findings と baseline を比較し new / worse / resolved / unchanged を返す。
    .DESCRIPTION
      Baseline が $null の場合は Compared=$false で件数は 0。
      同じ baseline と同じ findings なら何度呼んでも同じ集計になる。
    .OUTPUTS
      PSCustomObject: Compared, New, Worse, Resolved, Unchanged,
                      NewKeys[], WorseKeys[], ResolvedKeys[], UnchangedKeys[]
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][AllowEmptyCollection()][object[]]$Findings,
        [AllowNull()]$Baseline,
        [string]$Root = '.'
    )

    if ($null -eq $Baseline) {
        return [pscustomobject]@{
            Compared      = $false
            New           = 0
            Worse         = 0
            Resolved      = 0
            Unchanged     = 0
            NewKeys       = @()
            WorseKeys     = @()
            ResolvedKeys  = @()
            UnchangedKeys = @()
        }
    }

    $currentEntries = New-BaselineKeyEntries -Findings $Findings -Root $Root
    $currentMap = @{}
    foreach ($entry in @($currentEntries)) {
        if (-not $currentMap.ContainsKey($entry.Key) -or [double]$currentMap[$entry.Key] -lt [double]$entry.Value) {
            $currentMap[$entry.Key] = [double]$entry.Value
        }
    }

    $baselineMap = @{}
    foreach ($entry in @($Baseline.Findings)) {
        if ($null -eq $entry) { continue }
        $key = [string](Get-BaselineValue $entry 'key')
        if ([string]::IsNullOrWhiteSpace($key)) { continue }
        $value = Get-BaselineValue $entry 'value'
        if ($null -eq $value) { $value = 0 }
        if (-not $baselineMap.ContainsKey($key) -or [double]$baselineMap[$key] -lt [double]$value) {
            $baselineMap[$key] = [double]$value
        }
    }

    $newKeys = New-Object System.Collections.Generic.List[string]
    $worseKeys = New-Object System.Collections.Generic.List[string]
    $resolvedKeys = New-Object System.Collections.Generic.List[string]
    $unchangedKeys = New-Object System.Collections.Generic.List[string]

    foreach ($key in @($currentMap.Keys)) {
        if (-not $baselineMap.ContainsKey($key)) {
            $newKeys.Add($key)
        } elseif ([double]$currentMap[$key] -gt [double]$baselineMap[$key]) {
            $worseKeys.Add($key)
        } else {
            $unchangedKeys.Add($key)
        }
    }
    foreach ($key in @($baselineMap.Keys)) {
        if (-not $currentMap.ContainsKey($key)) { $resolvedKeys.Add($key) }
    }

    return [pscustomobject]@{
        Compared      = $true
        New           = $newKeys.Count
        Worse         = $worseKeys.Count
        Resolved      = $resolvedKeys.Count
        Unchanged     = $unchangedKeys.Count
        NewKeys       = @($newKeys.ToArray() | Sort-Object)
        WorseKeys     = @($worseKeys.ToArray() | Sort-Object)
        ResolvedKeys  = @($resolvedKeys.ToArray() | Sort-Object)
        UnchangedKeys = @($unchangedKeys.ToArray() | Sort-Object)
    }
}

Export-ModuleMember -Function Read-Baseline, Write-Baseline, Compare-Baseline, Get-ComplexityConfigHash
