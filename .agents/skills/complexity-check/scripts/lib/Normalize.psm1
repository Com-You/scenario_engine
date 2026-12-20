# Normalize.psm1 - complexity-check の正規化 (重複排除・レベル判定・カバレッジ)
# 利用者: measure-complexity.ps1 / Report / Gate / テスト
# 依存: Common.psm1, PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# 設計: docs/design/complexity-check.md「正規化とレベル判定」
# 注意: RawFinding.File は絶対パスでも相対パスでもよい。出力は必ず
#       Root 相対の '/' 区切りへ揃える (findings / baseline キー / レポートで共通)。

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop

$script:IsWindowsPlatform = ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT)
$script:FileScopeMetrics = @('cyclomaticTotal')
$script:AllLevels = @('report', 'warn', 'fail')

function Get-NormalizeValue {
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

function Convert-NormalizeToHashtable {
    # 設定値をネストした hashtable へ揃える (配列の順序は保持)
    param($Value)
    if ($null -eq $Value) { return $null }
    if ($Value -is [System.Collections.IDictionary]) {
        $h = @{}
        foreach ($k in @($Value.Keys)) { $h[$k] = Convert-NormalizeToHashtable -Value $Value[$k] }
        return $h
    }
    if ($Value -is [System.Array]) {
        $items = @()
        foreach ($item in @($Value)) { $items += @(Convert-NormalizeToHashtable -Value $item) }
        Write-Output -NoEnumerate -InputObject $items
        return
    }
    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        $h = @{}
        foreach ($p in @($Value.PSObject.Properties)) {
            if ($p.MemberType -eq 'NoteProperty' -or $p.MemberType -eq 'Property') {
                $h[$p.Name] = Convert-NormalizeToHashtable -Value $p.Value
            }
        }
        return $h
    }
    return $Value
}

function Merge-NormalizeDeep {
    # 深いマージ (後勝ち、null は明示的な無効化として残す)
    param($Base, $Override)
    if ($null -eq $Override) { return $Base }
    if ($null -eq $Base) { return $Override }
    if (($Base -is [System.Collections.IDictionary]) -and ($Override -is [System.Collections.IDictionary])) {
        $result = @{}
        foreach ($k in @($Base.Keys)) { $result[$k] = $Base[$k] }
        foreach ($k in @($Override.Keys)) {
            $baseValue = $null
            $hasBase = $result.Contains($k)
            if ($hasBase) { $baseValue = $result[$k] }
            $overrideValue = $Override[$k]
            if ($hasBase -and ($baseValue -is [System.Collections.IDictionary]) -and ($overrideValue -is [System.Collections.IDictionary])) {
                $result[$k] = Merge-NormalizeDeep -Base $baseValue -Override $overrideValue
            } else {
                $result[$k] = $overrideValue
            }
        }
        return $result
    }
    return $Override
}

function Get-NormalizeFileKeyPart {
    # 同一性判定用のファイル部分 (Windows のみ大小無視)
    param([string]$File)
    if ($script:IsWindowsPlatform) { return $File.ToLowerInvariant() }
    return $File
}

function Get-NormalizeRelativeFile {
    # Root 相対 '/' 区切りへ正規化する (ルート外は COMPLEXITY_PATH_OUTSIDE_ROOT)
    param([string]$Root, [string]$File)
    if ([string]::IsNullOrWhiteSpace($File)) { return '' }
    return (Get-RelativePathNormalized -Root $Root -Path $File)
}

function Get-NormalizeLanguage {
    # 拡張子から言語を推定する
    param([string]$File)
    if ([string]::IsNullOrWhiteSpace($File)) { return $null }
    $ext = [System.IO.Path]::GetExtension($File).ToLowerInvariant()
    switch ($ext) {
        '.py' { return 'python' }
        '.ts' { return 'typescript' }
        '.tsx' { return 'typescript' }
        '.js' { return 'javascript' }
        '.jsx' { return 'javascript' }
        '.go' { return 'go' }
        '.rs' { return 'rust' }
        '.ps1' { return 'powershell' }
        '.psm1' { return 'powershell' }
        default { return $null }
    }
}

function Get-NormalizeToolConfidence {
    # ToolResult の confidence (既定 exact / heuristic-powershell は heuristic)
    param($ToolResult)
    $confidence = [string](Get-NormalizeValue $ToolResult 'Confidence')
    if (-not [string]::IsNullOrWhiteSpace($confidence)) { return $confidence.ToLowerInvariant() }
    $tool = [string](Get-NormalizeValue $ToolResult 'Tool')
    if ($tool -ieq 'heuristic-powershell') { return 'heuristic' }
    return 'exact'
}

function Get-NormalizeEffectiveThresholds {
    # ルート相対パスに一致する overrides を配列順に深いマージした実効閾値
    param($Config, [string]$RelativeFile, [hashtable]$Cache)
    $key = Get-NormalizeFileKeyPart $RelativeFile
    if ($Cache.ContainsKey($key)) { return $Cache[$key] }

    $thresholds = Convert-NormalizeToHashtable -Value (Get-NormalizeValue $Config 'Thresholds')
    if ($null -eq $thresholds) { $thresholds = @{} }

    $overrides = Get-NormalizeValue $Config 'Overrides'
    if ($null -ne $overrides) {
        $regexOptions = [System.Text.RegularExpressions.RegexOptions]::None
        if ($script:IsWindowsPlatform) { $regexOptions = [System.Text.RegularExpressions.RegexOptions]::IgnoreCase }
        foreach ($entry in @($overrides)) {
            if ($null -eq $entry) { continue }
            $pattern = [string](Get-NormalizeValue $entry 'path')
            if ([string]::IsNullOrWhiteSpace($pattern)) { continue }
            $regex = Convert-GlobToRegex -Pattern $pattern
            if (-not [regex]::IsMatch($RelativeFile, $regex, $regexOptions)) { continue }
            $overrideThresholds = Convert-NormalizeToHashtable -Value (Get-NormalizeValue $entry 'thresholds')
            if ($null -ne $overrideThresholds) {
                $thresholds = Merge-NormalizeDeep -Base $thresholds -Override $overrideThresholds
            }
        }
    }

    $Cache[$key] = $thresholds
    return $thresholds
}

function Get-NormalizeLevel {
    # 非 null の最大レベルで value > threshold (等値は発火しない)
    param($Thresholds, [string]$Metric, $Value)
    $scopeName = 'function'
    if ($script:FileScopeMetrics -contains $Metric) { $scopeName = 'file' }
    $scope = Get-NormalizeValue $Thresholds $scopeName
    if ($null -eq $scope) { return $null }
    $metricNode = Get-NormalizeValue $scope $Metric
    if ($null -eq $metricNode) { return $null }

    $number = [double]$Value
    $level = $null
    foreach ($candidate in $script:AllLevels) {
        $threshold = Get-NormalizeValue $metricNode $candidate
        if ($null -eq $threshold) { continue }
        if ($number -gt [double]$threshold) { $level = $candidate }
    }
    return $level
}

function Get-NormalizeMetricList {
    # 設定上の非 null 指標 (function / file の順、重複は最初の scope を採用)
    param($Thresholds)
    $result = New-Object System.Collections.Generic.List[object]
    $seen = @{}
    foreach ($scopeName in @('function', 'file')) {
        $scope = Get-NormalizeValue $Thresholds $scopeName
        if ($null -eq $scope) { continue }
        if ($scope -is [System.Collections.IDictionary]) {
            $names = @($scope.Keys)
        } else {
            $names = @($scope.PSObject.Properties.Name)
        }
        foreach ($name in $names) {
            $metric = [string]$name
            if ($seen.ContainsKey($metric)) { continue }
            $metricNode = Get-NormalizeValue $scope $metric
            $hasThreshold = $false
            foreach ($levelName in $script:AllLevels) {
                if ($null -ne (Get-NormalizeValue $metricNode $levelName)) { $hasThreshold = $true; break }
            }
            if ($hasThreshold) {
                $seen[$metric] = $true
                $result.Add([pscustomobject]@{ Metric = $metric; Scope = $scopeName })
            }
        }
    }
    return ,$result.ToArray()
}

function Test-NormalizeToolCoversMetric {
    # ツールが指標を扱うか。Metrics が空の error / opaque / heuristic は全指標扱い。
    param($ToolResult, [string]$Metric)
    $status = ([string](Get-NormalizeValue $ToolResult 'Status')).ToLowerInvariant()
    $reason = ([string](Get-NormalizeValue $ToolResult 'ReasonCode')).ToLowerInvariant()
    $metrics = @()
    $metricsValue = Get-NormalizeValue $ToolResult 'Metrics'
    if ($null -ne $metricsValue) { $metrics = @($metricsValue) }
    if ($metrics.Count -gt 0) {
        foreach ($m in $metrics) { if ([string]$m -ieq $Metric) { return $true } }
        return $false
    }
    if ((Get-NormalizeToolConfidence -ToolResult $ToolResult) -eq 'heuristic' -and ($status -eq 'used' -or $status -eq 'report-only')) { return $true }
    if ($status -eq 'error') { return $true }
    if ($status -eq 'skipped' -and $reason -eq 'cannot-enforce-threshold') { return $true }
    return $false
}

function Get-NormalizeCoverage {
    # 言語×非 null 指標の coverage を生成する
    param($ToolResults, $Files, $Thresholds)
    $toolList = @()
    if ($null -ne $ToolResults) {
        foreach ($t in @($ToolResults)) { if ($null -ne $t) { $toolList += $t } }
    }

    $languages = New-Object System.Collections.Generic.List[string]
    $seenLanguage = @{}
    $addLanguage = {
        param([string]$Language)
        if ([string]::IsNullOrWhiteSpace($Language)) { return }
        $key = $Language.ToLowerInvariant()
        if (-not $seenLanguage.ContainsKey($key)) {
            $seenLanguage[$key] = $true
            $languages.Add($Language)
        }
    }
    foreach ($file in @($Files)) {
        $derived = Get-NormalizeLanguage -File ([string]$file)
        if ($derived) { & $addLanguage $derived }
    }
    foreach ($tool in $toolList) {
        & $addLanguage ([string](Get-NormalizeValue $tool 'Language'))
    }

    $metrics = Get-NormalizeMetricList -Thresholds $Thresholds
    $coverage = New-Object System.Collections.Generic.List[object]
    $sortedLanguages = @($languages | Sort-Object)
    foreach ($language in $sortedLanguages) {
        $languageTools = @($toolList | Where-Object {
                ([string](Get-NormalizeValue $_ 'Language')) -ieq $language
            })
        foreach ($metricInfo in $metrics) {
            $metric = $metricInfo.Metric
            $available = New-Object System.Collections.Generic.List[object]
            $heuristic = New-Object System.Collections.Generic.List[object]
            $cannotEnforce = $false
            $toolError = $false
            foreach ($tool in $languageTools) {
                if (-not (Test-NormalizeToolCoversMetric -ToolResult $tool -Metric $metric)) { continue }
                $status = ([string](Get-NormalizeValue $tool 'Status')).ToLowerInvariant()
                $reason = ([string](Get-NormalizeValue $tool 'ReasonCode')).ToLowerInvariant()
                $confidence = Get-NormalizeToolConfidence -ToolResult $tool
                if ($confidence -eq 'heuristic' -and ($status -eq 'used' -or $status -eq 'report-only')) {
                    $heuristic.Add($tool)
                } elseif ($status -eq 'used' -and $confidence -eq 'exact') {
                    $available.Add($tool)
                } elseif ($status -eq 'report-only') {
                    $cannotEnforce = $true
                } elseif ($status -eq 'skipped' -and $reason -eq 'cannot-enforce-threshold') {
                    $cannotEnforce = $true
                } elseif ($status -eq 'error') {
                    $toolError = $true
                }
            }

            $statusValue = 'unavailable'
            $reasonCode = 'no-tool'
            $usedTools = @()
            $verified = $false
            if ($available.Count -gt 0) {
                $statusValue = 'available'
                $reasonCode = $null
                $usedTools = @($available | ForEach-Object { [string](Get-NormalizeValue $_ 'Tool') })
                $verified = $true
                foreach ($tool in $available) {
                    if (-not [bool](Get-NormalizeValue $tool 'SemanticsVerified')) { $verified = $false }
                }
            } elseif ($heuristic.Count -gt 0) {
                $statusValue = 'heuristic'
                $reasonCode = $null
                $usedTools = @($heuristic | ForEach-Object { [string](Get-NormalizeValue $_ 'Tool') })
                $verified = $false
            } elseif ($cannotEnforce) {
                $statusValue = 'unavailable'
                $reasonCode = 'cannot-enforce-threshold'
            } elseif ($toolError) {
                $statusValue = 'unavailable'
                $reasonCode = 'tool-error'
            }

            $coverage.Add([pscustomobject]@{
                    Language          = $language
                    Metric            = $metric
                    Status            = $statusValue
                    Tools             = @($usedTools)
                    ReasonCode        = $reasonCode
                    SemanticsVerified = $verified
                })
        }
    }
    return ,$coverage.ToArray()
}

function Convert-ToFindings {
    <#
    .SYNOPSIS
      RawFinding / ToolResult / 対象ファイル / 設定を、レベル付き findings と coverage へ正規化する。
    .DESCRIPTION
      - 重複排除キー: file|line|metric|tool|function (同一キーは最大値)
      - レベル: overrides 適用後の閾値に対し value > threshold (等値は発火しない)
      - coverage: 言語×非 null 指標。available / heuristic / unavailable
      - ファイル指標 cyclomaticTotal: ツールがファイル値を持たない場合は
        同一ファイルの function cyclomatic の合計を合成する。
      File は必ず Root 相対 '/' 区切りで返す。
    .OUTPUTS
      PSCustomObject: { Findings = Finding[]; Coverage = Coverage[] }
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][AllowEmptyCollection()][object[]]$RawFindings,
        [AllowNull()][object[]]$ToolResults,
        [AllowNull()]$Files,
        [Parameter(Mandatory)]$Config,
        [Parameter(Mandatory)][string]$Root
    )

    $toolList = @()
    if ($null -ne $ToolResults) {
        foreach ($t in @($ToolResults)) { if ($null -ne $t) { $toolList += $t } }
    }
    $toolConfidence = @{}
    foreach ($tool in $toolList) {
        $id = [string](Get-NormalizeValue $tool 'Tool')
        if (-not [string]::IsNullOrWhiteSpace($id)) {
            $toolConfidence[$id] = Get-NormalizeToolConfidence -ToolResult $tool
        }
    }

    $fileList = @()
    if ($null -ne $Files) {
        $inner = Get-NormalizeValue $Files 'Files'
        if ($null -ne $inner) { $fileList = @($inner) } else { $fileList = @($Files) }
    }

    # 1. RawFinding を正規化して重複排除 (最大値)
    $map = New-Object System.Collections.Hashtable ([System.StringComparer]::Ordinal)
    foreach ($raw in @($RawFindings)) {
        if ($null -eq $raw) { continue }
        $metric = [string](Get-NormalizeValue $raw 'Metric')
        if ([string]::IsNullOrWhiteSpace($metric)) { continue }
        $file = Get-NormalizeRelativeFile -Root $Root -File ([string](Get-NormalizeValue $raw 'File'))
        if ([string]::IsNullOrWhiteSpace($file)) { continue }
        $line = [int](Get-NormalizeValue $raw 'Line')
        $function = [string](Get-NormalizeValue $raw 'Function')
        $tool = [string](Get-NormalizeValue $raw 'Tool')
        $value = Get-NormalizeValue $raw 'Value'
        if ($null -eq $value) { $value = 0 }

        $language = [string](Get-NormalizeValue $raw 'Language')
        if ([string]::IsNullOrWhiteSpace($language)) { $language = [string](Get-NormalizeLanguage -File $file) }
        $confidence = [string](Get-NormalizeValue $raw 'Confidence')
        if ([string]::IsNullOrWhiteSpace($confidence)) {
            if ($toolConfidence.ContainsKey($tool)) { $confidence = $toolConfidence[$tool] } else { $confidence = 'exact' }
        }
        $confidence = $confidence.ToLowerInvariant()

        $key = '{0}|{1}|{2}|{3}|{4}' -f (Get-NormalizeFileKeyPart $file), $line, $metric, $tool, $function
        $candidate = [pscustomobject]@{
            File       = $file
            Line       = $line
            Function   = $function
            Metric     = $metric
            Value      = $value
            Tool       = $tool
            Language   = $language
            Confidence = $confidence
        }
        if (-not $map.ContainsKey($key)) {
            $map[$key] = $candidate
        } elseif ([double]$map[$key].Value -lt [double]$value) {
            $map[$key] = $candidate
        }
    }

    $normalized = New-Object System.Collections.Generic.List[object]
    foreach ($item in $map.Values) { $normalized.Add($item) }

    # 2. ファイル指標 cyclomaticTotal の合成 (ツールがファイル値を出していない場合のみ)
    $fileTotalPresent = @{}
    foreach ($finding in $normalized) {
        if ($finding.Metric -ieq 'cyclomaticTotal') {
            $fileTotalPresent[(Get-NormalizeFileKeyPart $finding.File)] = $true
        }
    }
    $sums = @{}
    foreach ($finding in $normalized) {
        if ($finding.Metric -ine 'cyclomatic') { continue }
        $fileKey = Get-NormalizeFileKeyPart $finding.File
        if (-not $sums.ContainsKey($fileKey)) {
            $sums[$fileKey] = @{
                File       = $finding.File
                Sum        = [double]0
                ToolNames  = @{}
                AllExact   = $true
                Language   = $finding.Language
            }
        }
        $entry = $sums[$fileKey]
        $entry.Sum = [double]$entry.Sum + [double]$finding.Value
        $entry.ToolNames[$finding.Tool] = $true
        if ($finding.Confidence -ne 'exact') { $entry.AllExact = $false }
    }
    foreach ($fileKey in @($sums.Keys)) {
        if ($fileTotalPresent.ContainsKey($fileKey)) { continue }
        $entry = $sums[$fileKey]
        $toolName = 'aggregate'
        if ($entry.ToolNames.Count -eq 1) {
            foreach ($k in $entry.ToolNames.Keys) { $toolName = [string]$k }
        }
        $confidence = 'exact'
        if (-not $entry.AllExact) { $confidence = 'heuristic' }
        $normalized.Add([pscustomobject]@{
                File       = $entry.File
                Line       = 1
                Function   = ''
                Metric     = 'cyclomaticTotal'
                Value      = [int]$entry.Sum
                Tool       = $toolName
                Language   = $entry.Language
                Confidence = $confidence
            })
    }

    # 3. レベル判定 (report/warn/fail のどれも超えない finding は出さない)
    $heuristicNode = Get-NormalizeValue $Config 'Heuristic'
    $heuristicCanFail = $false
    if ($null -ne $heuristicNode) { $heuristicCanFail = [bool](Get-NormalizeValue $heuristicNode 'CanFail') }
    $thresholdCache = @{}
    $findings = New-Object System.Collections.Generic.List[object]
    foreach ($finding in $normalized) {
        $effective = Get-NormalizeEffectiveThresholds -Config $Config -RelativeFile $finding.File -Cache $thresholdCache
        $level = Get-NormalizeLevel -Thresholds $effective -Metric $finding.Metric -Value $finding.Value
        if ($null -eq $level) { continue }
        if (-not $heuristicCanFail -and $finding.Confidence -eq 'heuristic' -and $level -eq 'fail') { $level = 'warn' }
        $findings.Add([pscustomobject]@{
                File       = $finding.File
                Line       = $finding.Line
                Function   = $finding.Function
                Metric     = $finding.Metric
                Value      = $finding.Value
                Level      = $level
                Tool       = $finding.Tool
                Language   = $finding.Language
                Confidence = $finding.Confidence
            })
    }

    $sortedFindings = @($findings.ToArray() | Sort-Object `
            @{ Expression = { Get-NormalizeFileKeyPart ([string]$_.File) } }, `
            @{ Expression = { [int]$_.Line } }, `
            @{ Expression = { [string]$_.Function } }, `
            @{ Expression = { [string]$_.Metric } }, `
            @{ Expression = { [string]$_.Tool } })

    # 4. coverage
    $thresholdsForCoverage = Convert-NormalizeToHashtable -Value (Get-NormalizeValue $Config 'Thresholds')
    $coverage = Get-NormalizeCoverage -ToolResults $toolList -Files $fileList -Thresholds $thresholdsForCoverage

    return [pscustomobject]@{
        Findings = @($sortedFindings)
        Coverage = @($coverage)
    }
}

Export-ModuleMember -Function Convert-ToFindings
