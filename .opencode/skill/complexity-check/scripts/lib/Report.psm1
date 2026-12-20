# Report.psm1 - complexity-check の決定的レンダリング
# 利用者: measure-complexity.ps1 / Gate / テスト
# 依存: Common.psm1, PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# 設計: docs/design/complexity-check.md「レポート」
# 注意:
#   - Markdown 必須見出し: ## Summary / ## Tools / ## Coverage / ## Findings / ## Baseline。
#   - JSON は complexity-report/v1、固定キー順・配列ソート。generatedAt は -NoTimestamp で省略。
#   - Findings は上位 50 件をスコア降順で出し、全件数と -Format json への案内を出す。

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop

$script:ReportSchema = 'complexity-report/v1'
$script:ReportTopFindingsLimit = 50

function Get-ReportValue {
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

function Get-ReportString {
    param($Object, [string]$Name, [string]$Default = '')
    $value = Get-ReportValue -Object $Object -Name $Name
    if ($null -eq $value) { return $Default }
    if ($value -is [System.Collections.IDictionary] -or $value -is [System.Management.Automation.PSCustomObject]) { return $Default }
    if ($value -is [bool]) { if ($value) { return 'true' } return 'false' }
    if ($value -is [int] -or $value -is [double] -or $value -is [single] -or $value -is [decimal]) { return [string]$value }
    if ($value -is [System.DateTime] -or $value -is [System.DateTimeOffset]) { return [string]$value }
    if ($value -is [System.Array]) { return (@($value) -join ',') }
    return [string]$value
}

function Get-ReportOrdinalKey {
    # Ordinal 比較用の複合キーを作る。区切りは NUL（通常のパス・名前に含まれない）。
    param([string[]]$Parts)
    return ([string]::Join("`0", $Parts))
}

function Sort-ReportOrdinal {
    # Sort-Object はカルチャ依存のため、Ordinal で複合キーを比較して並べる。
    param([object[]]$Items, [scriptblock]$KeySelector)
    $pairs = New-Object System.Collections.Generic.List[object]
    foreach ($item in @($Items)) {
        if ($null -eq $item) { continue }
        $pairs.Add([pscustomobject]@{ Key = [string](& $KeySelector $item); Item = $item })
    }
    $keys = @($pairs | ForEach-Object { $_.Key })
    $values = @($pairs | ForEach-Object { $_.Item })
    if ($keys.Count -eq 0) { return @() }
    [Array]::Sort($keys, $values, [System.StringComparer]::Ordinal)
    return @($values)
}

function Get-ReportTools {
    # tools[] を (language, tool) 順にソートして返す（Ordinal・決定的）
    param($Tools)
    $list = New-Object System.Collections.Generic.List[object]
    if ($null -ne $Tools) {
        foreach ($t in @($Tools)) { if ($null -ne $t) { $list.Add($t) } }
    }
    return @(Sort-ReportOrdinal -Items $list.ToArray() -KeySelector {
        param($t)
        Get-ReportOrdinalKey @([string](Get-ReportValue -Object $t -Name 'Language'), [string](Get-ReportValue -Object $t -Name 'Tool'))
    })
}

function Get-ReportCoverageSorted {
    # coverage[] を (language, metric) 順にソートして返す（Ordinal・決定的）
    param($Coverage)
    $list = New-Object System.Collections.Generic.List[object]
    if ($null -ne $Coverage) {
        foreach ($c in @($Coverage)) { if ($null -ne $c) { $list.Add($c) } }
    }
    return @(Sort-ReportOrdinal -Items $list.ToArray() -KeySelector {
        param($c)
        Get-ReportOrdinalKey @([string](Get-ReportValue -Object $c -Name 'Language'), [string](Get-ReportValue -Object $c -Name 'Metric'))
    })
}

function Get-ReportFindingsSorted {
    # findings[] を (file, line, metric, tool) 順にソートして返す（Ordinal・決定的）
    param($Findings)
    $list = New-Object System.Collections.Generic.List[object]
    if ($null -ne $Findings) {
        foreach ($f in @($Findings)) { if ($null -ne $f) { $list.Add($f) } }
    }
    return @(Sort-ReportOrdinal -Items $list.ToArray() -KeySelector {
        param($f)
        Get-ReportOrdinalKey @([string](Get-ReportValue -Object $f -Name 'File'), ('{0:D10}' -f [int](Get-ReportValue -Object $f -Name 'Line')), [string](Get-ReportValue -Object $f -Name 'Metric'), [string](Get-ReportValue -Object $f -Name 'Tool'))
    })
}

function Get-ReportGateExitCode {
    param($Result)
    $gate = Get-ReportValue -Object $Result -Name 'gate'
    if ($null -eq $gate) { return 0 }
    $code = Get-ReportValue -Object $gate -Name 'ExitCode'
    if ($null -eq $code) { return 0 }
    return [int]$code
}

function Get-ReportSummaryCounts {
    param($Findings)
    $counts = @{ report = 0; warn = 0; fail = 0 }
    if ($null -eq $Findings) { return $counts }
    foreach ($f in @($Findings)) {
        if ($null -eq $f) { continue }
        $level = Get-ReportString -Object $f -Name 'level'
        if ($level -eq 'report') { $counts.report = $counts.report + 1 }
        elseif ($level -eq 'warn') { $counts.warn = $counts.warn + 1 }
        elseif ($level -eq 'fail') { $counts.fail = $counts.fail + 1 }
    }
    return $counts
}

function Get-ReportScope {
    param($Result)
    $scope = Get-ReportValue -Object $Result -Name 'scope'
    $scopeObj = [pscustomobject]@{
        Type = (Get-ReportString -Object $scope -Name 'type' -Default 'all')
        Base = (Get-ReportString -Object $scope -Name 'base' -Default '')
        Root = (Get-ReportString -Object $scope -Name 'root' -Default '.')
        Files = [int](Get-ReportValue -Object $scope -Name 'files')
        SkippedTooLarge = [int](Get-ReportValue -Object $scope -Name 'tooLarge')
        SkippedBinary = [int](Get-ReportValue -Object $scope -Name 'binary')
        SkippedReparsePoint = [int](Get-ReportValue -Object $scope -Name 'reparsePoint')
    }
    return $scopeObj
}

function Get-ReportBaseline {
    param($Result)
    $baselineValue = Get-ReportValue -Object $Result -Name 'baseline'
    $baseline = [pscustomobject]@{
        Compared = [bool](Get-ReportValue -Object $baselineValue -Name 'Compared')
        New = [int](Get-ReportValue -Object $baselineValue -Name 'New')
        Worse = [int](Get-ReportValue -Object $baselineValue -Name 'Worse')
        Resolved = [int](Get-ReportValue -Object $baselineValue -Name 'Resolved')
        Unchanged = [int](Get-ReportValue -Object $baselineValue -Name 'Unchanged')
    }
    return $baseline
}

function Sort-ReportRanked {
    # 上位表示用: value 降順、同値は file/line/metric/tool の Ordinal 昇順（決定的）。
    param($Findings)
    $pairs = New-Object System.Collections.Generic.List[object]
    foreach ($f in @($Findings)) {
        if ($null -eq $f) { continue }
        $value = 0
        try { $value = [double](Get-ReportValue -Object $f -Name 'value') } catch { $value = 0 }
        $pairs.Add([pscustomobject]@{
            Value = $value
            Key   = Get-ReportOrdinalKey @([string](Get-ReportValue -Object $f -Name 'File'), ('{0:D10}' -f [int](Get-ReportValue -Object $f -Name 'Line')), [string](Get-ReportValue -Object $f -Name 'Metric'), [string](Get-ReportValue -Object $f -Name 'Tool'))
            Item  = $f
        })
    }
    $array = $pairs.ToArray()
    [Array]::Sort($array, [System.Comparison[object]]{
        param($a, $b)
        if ($a.Value -ne $b.Value) {
            if ($a.Value -gt $b.Value) { return -1 }
            return 1
        }
        return [System.StringComparer]::Ordinal.Compare($a.Key, $b.Key)
    })
    return @($array | ForEach-Object { $_.Item })
}

function Get-ReportMarkdown {
    # 決定的な Markdown レンダリング。見出し: ## Summary / ## Tools / ## Coverage / ## Findings / ## Baseline
    param($Result)
    $schema = Get-ReportString -Object $Result -Name 'schema' -Default $script:ReportSchema
    $mode = Get-ReportString -Object $Result -Name 'mode' -Default 'advisory'
    $gateExitCode = Get-ReportGateExitCode -Result $Result
    $scope = Get-ReportScope -Result $Result
    $baseline = Get-ReportBaseline -Result $Result
    $tools = @(Get-ReportTools -Tools (Get-ReportValue -Object $Result -Name 'tools'))
    $coverage = @(Get-ReportCoverageSorted -Coverage (Get-ReportValue -Object $Result -Name 'coverage'))
    $findings = @(Get-ReportFindingsSorted -Findings (Get-ReportValue -Object $Result -Name 'findings'))
    $counts = Get-ReportSummaryCounts -Findings $findings

    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add('## Summary')
    $lines.Add('')
    $lines.Add('- schema: ' + $schema)
    $lines.Add('- mode: ' + $mode)
    $lines.Add('- gate exit code: ' + $gateExitCode)
    $lines.Add(('- findings: report=' + $counts.report + ' warn=' + $counts.warn + ' fail=' + $counts.fail))
    $lines.Add(('- scope: type=' + $scope.Type + ', files=' + $scope.Files + ', skipped tooLarge=' + $scope.SkippedTooLarge + ', binary=' + $scope.SkippedBinary + ', reparsePoint=' + $scope.SkippedReparsePoint))

    $hasCoverageWarning = $false
    foreach ($entry in @($coverage)) {
        if ($null -eq $entry) { continue }
        $status = Get-ReportString -Object $entry -Name 'status' -Default 'unavailable'
        $isWarning = ($status -eq 'unavailable')
        if (($status -eq 'available') -and ([bool](Get-ReportValue -Object $entry -Name 'semanticsVerified') -eq $false)) { $isWarning = $true }
        if (-not $isWarning) { continue }
        $hasCoverageWarning = $true
        $language = Get-ReportString -Object $entry -Name 'language'
        $metricName = Get-ReportString -Object $entry -Name 'metric'
        $unverifiedText = ''
        if ($status -eq 'available') { $unverifiedText = ' (unverified)' }
        $lines.Add(('- coverage warning: ' + $language + ' / ' + $metricName + ' ' + $status + $unverifiedText))
    }
    if (-not $hasCoverageWarning) {
        $lines.Add('- coverage warnings: none')
    }

    $lines.Add('')
    $lines.Add('## Tools')
    $lines.Add('')
    $lines.Add('| language | tool | status | version | reasonCode | semanticsVerified |')
    $lines.Add('| --- | --- | --- | --- | --- | --- |')
    foreach ($t in @($tools)) {
        if ($null -eq $t) { continue }
        $language = Get-ReportString -Object $t -Name 'language'
        $toolName = Get-ReportString -Object $t -Name 'tool'
        $status = Get-ReportString -Object $t -Name 'status' -Default 'skipped'
        $version = Get-ReportString -Object $t -Name 'version' -Default ''
        $reasonCode = Get-ReportString -Object $t -Name 'reasonCode' -Default ''
        $semanticsVerified = [bool](Get-ReportValue -Object $t -Name 'semanticsVerified')
        $semanticsText = 'false'
        if ($semanticsVerified) { $semanticsText = 'true' }
        $lines.Add(('| ' + $language + ' | ' + $toolName + ' | ' + $status + ' | ' + $version + ' | ' + $reasonCode + ' | ' + $semanticsText + ' |'))
    }

    $lines.Add('')
    $lines.Add('## Coverage')
    $lines.Add('')
    foreach ($c in @($coverage)) {
        if ($null -eq $c) { continue }
        $language = Get-ReportString -Object $c -Name 'language'
        $metricName = Get-ReportString -Object $c -Name 'metric'
        $status = Get-ReportString -Object $c -Name 'status' -Default 'unavailable'
        $toolsValue = Get-ReportValue -Object $c -Name 'tools'
        $toolsList = @()
        if ($null -ne $toolsValue) {
            foreach ($t in @($toolsValue)) {
                if ($null -eq $t) { continue }
                if ($t -is [string]) { $toolsList += @($t) } else { $toolsList += @(Get-ReportString -Object $t -Name 'tool') }
            }
        }
        $toolsJoined = ($toolsList -join ',')
        $reasonCode = Get-ReportString -Object $c -Name 'reasonCode' -Default ''
        $semanticsVerified = [bool](Get-ReportValue -Object $c -Name 'semanticsVerified')
        $semanticsText = 'false'
        if ($semanticsVerified) { $semanticsText = 'true' }
        $lineText = '- ' + $language + ' / ' + $metricName + ': ' + $status
        if (($status -eq 'available') -and (-not $semanticsVerified)) { $lineText = $lineText + ' (unverified)' }
        $lineText = $lineText + ' (semanticsVerified=' + $semanticsText + ', tools=' + $toolsJoined + ', reasonCode=' + $reasonCode + ')'
        $lines.Add($lineText)
    }

    $lines.Add('')
    $lines.Add('## Findings')
    $lines.Add('')
    $ranked = @(Sort-ReportRanked -Findings $findings)
    $shownCount = @($ranked).Count
    if ($shownCount -gt $script:ReportTopFindingsLimit) { $shownCount = $script:ReportTopFindingsLimit }
    $shown = 0
    foreach ($f in @($ranked)) {
        if ($shown -ge $shownCount) { break }
        if ($null -eq $f) { continue }
        $file = Get-ReportString -Object $f -Name 'file'
        $line = [int](Get-ReportValue -Object $f -Name 'line')
        $function = Get-ReportString -Object $f -Name 'function'
        $metricName = Get-ReportString -Object $f -Name 'metric'
        $value = Get-ReportValue -Object $f -Name 'value'
        $level = Get-ReportString -Object $f -Name 'level'
        $toolName = Get-ReportString -Object $f -Name 'tool'
        $confidence = Get-ReportString -Object $f -Name 'confidence'
        $lines.Add(('- ' + $file + ' | L' + $line + ' | ' + $function + ' | ' + $metricName + ' | value=' + $value + ' | level=' + $level + ' | tool=' + $toolName + ' | confidence=' + $confidence))
        $shown = $shown + 1
    }
    $lines.Add('')
    $lines.Add('- total findings: ' + @($findings).Count)
    $lines.Add('- showing top ' + $shownCount + ' findings (limit ' + $script:ReportTopFindingsLimit + ')')
    $lines.Add('- full list: run with -Format json to get all findings.')

    $lines.Add('')
    $lines.Add('## Baseline')
    $lines.Add('')
    $lines.Add('- compared: ' + $baseline.Compared)
    $lines.Add('- new: ' + $baseline.New)
    $lines.Add('- worse: ' + $baseline.Worse)
    $lines.Add('- resolved: ' + $baseline.Resolved)
    $lines.Add('- unchanged: ' + $baseline.Unchanged)

    return ($lines -join "`n")
}

function Format-ComplexityReport {
    <#
    .SYNOPSIS
      complexity-report/v1 の JSON / Markdown 文字列を返す。
    .DESCRIPTION
      - Markdown 必須見出し: ## Summary / ## Tools / ## Coverage / ## Findings / ## Baseline。
      - JSON は complexity-report/v1、固定キー順・配列ソート。generatedAt は -NoTimestamp で省略。
      - Findings は上位 50 件をスコア降順で出し、全件数と -Format json への案内を出す。
    .OUTPUTS
      string: Markdown (`-Format md`) または JSON (`-Format json`)
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)]$Result,
        [ValidateSet('md','json')][string]$Format = 'md',
        [switch]$NoTimestamp
    )

    $schema = Get-ReportString -Object $Result -Name 'schema' -Default $script:ReportSchema
    $mode = Get-ReportString -Object $Result -Name 'mode' -Default 'advisory'
    $generatedAt = Get-ReportString -Object $Result -Name 'generatedAt'
    $scope = Get-ReportScope -Result $Result
    $tools = @(Get-ReportTools -Tools (Get-ReportValue -Object $Result -Name 'tools'))
    $coverage = @(Get-ReportCoverageSorted -Coverage (Get-ReportValue -Object $Result -Name 'coverage'))
    $findings = @(Get-ReportFindingsSorted -Findings (Get-ReportValue -Object $Result -Name 'findings'))
    $counts = Get-ReportSummaryCounts -Findings $findings
    $baseline = Get-ReportBaseline -Result $Result
    $gateExitCode = Get-ReportGateExitCode -Result $Result

    if ($Format -eq 'json') {
        $toolsJson = New-Object System.Collections.Generic.List[object]
        foreach ($t in @($tools)) {
            if ($null -eq $t) { continue }
            $metricsValue = Get-ReportValue -Object $t -Name 'metrics'
            $metricsList = @()
            if ($null -ne $metricsValue) {
                foreach ($m in @($metricsValue)) { if ($null -ne $m) { $metricsList += @([string]$m) } }
            }
            $toolsJson.Add([pscustomobject]@{
                language = Get-ReportString -Object $t -Name 'language'
                tool = Get-ReportString -Object $t -Name 'tool'
                status = Get-ReportString -Object $t -Name 'status' -Default 'skipped'
                version = Get-ReportString -Object $t -Name 'version' -Default ''
                metrics = @($metricsList)
                reasonCode = Get-ReportString -Object $t -Name 'reasonCode' -Default ''
                semanticsVerified = [bool](Get-ReportValue -Object $t -Name 'semanticsVerified')
            })
        }

        $coverageJson = New-Object System.Collections.Generic.List[object]
        foreach ($c in @($coverage)) {
            if ($null -eq $c) { continue }
            $toolsValue = Get-ReportValue -Object $c -Name 'tools'
            $toolsList = @()
            if ($null -ne $toolsValue) {
                foreach ($t in @($toolsValue)) {
                    if ($null -eq $t) { continue }
                    if ($t -is [string]) { $toolsList += @($t) } else { $toolsList += @(Get-ReportString -Object $t -Name 'tool') }
                }
            }
            $coverageJson.Add([pscustomobject]@{
                language = Get-ReportString -Object $c -Name 'language'
                metric = Get-ReportString -Object $c -Name 'metric'
                status = Get-ReportString -Object $c -Name 'status' -Default 'unavailable'
                tools = @($toolsList)
                reasonCode = Get-ReportString -Object $c -Name 'reasonCode' -Default ''
                semanticsVerified = [bool](Get-ReportValue -Object $c -Name 'semanticsVerified')
            })
        }

        $findingsJson = New-Object System.Collections.Generic.List[object]
        foreach ($f in @($findings)) {
            if ($null -eq $f) { continue }
            $findingsJson.Add([pscustomobject]@{
                file = Get-ReportString -Object $f -Name 'file'
                line = [int](Get-ReportValue -Object $f -Name 'line')
                function = Get-ReportString -Object $f -Name 'function'
                metric = Get-ReportString -Object $f -Name 'metric'
                value = [double](Get-ReportValue -Object $f -Name 'value')
                level = Get-ReportString -Object $f -Name 'level'
                tool = Get-ReportString -Object $f -Name 'tool'
                confidence = Get-ReportString -Object $f -Name 'confidence'
            })
        }

        $reportObject = [pscustomobject]@{
            schema = $schema
            mode = $mode
        }
        if (-not $NoTimestamp) { $reportObject | Add-Member -MemberType NoteProperty -Name 'generatedAt' -Value $generatedAt -Force }
        $reportObject | Add-Member -MemberType NoteProperty -Name 'scope' -Value ([pscustomobject]@{
            type = $scope.Type
            base = $scope.Base
            root = $scope.Root
            files = $scope.Files
            skipped = [pscustomobject]@{
                tooLarge = $scope.SkippedTooLarge
                binary = $scope.SkippedBinary
                reparsePoint = $scope.SkippedReparsePoint
            }
        }) -Force
        $reportObject | Add-Member -MemberType NoteProperty -Name 'tools' -Value @($toolsJson.ToArray()) -Force
        $reportObject | Add-Member -MemberType NoteProperty -Name 'coverage' -Value @($coverageJson.ToArray()) -Force
        $reportObject | Add-Member -MemberType NoteProperty -Name 'findings' -Value @($findingsJson.ToArray()) -Force
        $reportObject | Add-Member -MemberType NoteProperty -Name 'summary' -Value ([pscustomobject]@{
            report = $counts.report
            warn = $counts.warn
            fail = $counts.fail
        }) -Force
        $reportObject | Add-Member -MemberType NoteProperty -Name 'baseline' -Value ([pscustomobject]@{
            compared = $baseline.Compared
            new = $baseline.New
            worse = $baseline.Worse
            resolved = $baseline.Resolved
            unchanged = $baseline.Unchanged
        }) -Force

        return (ConvertTo-JsonDeterministic -InputObject $reportObject -MaxDepth 64)
    }

    return (Get-ReportMarkdown -Result $Result)
}

Export-ModuleMember -Function Format-ComplexityReport
