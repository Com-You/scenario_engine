# measure-heuristic.ps1 - Heuristic.psm1 の薄い CLI ラッパ
# 単体利用・デバッグ用。判定・正規化は行わない (measure-complexity.ps1 の責務)。
# 依存: scripts/lib/Common.psm1（決定的 JSON） と scripts/lib/Heuristic.psm1。PowerShell 5.1 対応。
# 注意: -Root の封じ込めは行わない。明示パスのデバッグ用途であり、
# measure-complexity.ps1 経由の実行では -Root 配下に制限される。Root 外の読み取りに使う場合は自己責任。

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string[]]$Path,

    [ValidateSet('md', 'json')]
    [string]$Format = 'md'
)

$ErrorActionPreference = 'Stop'

function ConvertTo-HeuristicRow {
    param($Finding)
    return [ordered]@{
        file       = [string]$Finding.File
        line       = [int]$Finding.Line
        function   = [string]$Finding.Function
        metric     = [string]$Finding.Metric
        value      = [int]$Finding.Value
        confidence = [string]$Finding.Confidence
        note       = if ($null -eq $Finding.Note) { $null } else { [string]$Finding.Note }
    }
}

$modulePath = Join-Path $PSScriptRoot 'lib/Heuristic.psm1'
Import-Module $modulePath -Force
Import-Module (Join-Path $PSScriptRoot 'lib/Common.psm1') -Force

try {
    $findings = @(Measure-PowerShellComplexity -Path $Path)
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 2
}

if ($Format -eq 'json') {
    $rows = @()
    foreach ($finding in $findings) { $rows += ,(ConvertTo-HeuristicRow -Finding $finding) }
    $document = [ordered]@{
        schema   = 'complexity-heuristic/v1'
        tool     = 'heuristic-powershell'
        language = 'powershell'
        findings = $rows
    }
    $json = ConvertTo-JsonDeterministic -InputObject $document -MaxDepth 6
    [Console]::Out.WriteLine($json)
    exit 0
}

# Markdown
$lines = New-Object System.Collections.Generic.List[string]
[void]$lines.Add('# PowerShell complexity (heuristic)')
[void]$lines.Add('')
[void]$lines.Add('| File | Line | Function | Metric | Value | Confidence |')
[void]$lines.Add('|---|---:|---|---|---:|---|')
foreach ($finding in $findings) {
    $functionName = ([string]$finding.Function).Replace('|', '\|')
    [void]$lines.Add(('| {0} | {1} | {2} | {3} | {4} | {5} |' -f $finding.File, $finding.Line, $functionName, $finding.Metric, $finding.Value, $finding.Confidence))
}

$notes = @($findings | Where-Object { $null -ne $_.Note } | ForEach-Object { $_.Note } | Select-Object -Unique)
if ($notes.Count -gt 0) {
    [void]$lines.Add('')
    [void]$lines.Add('## Notes')
    [void]$lines.Add('')
    foreach ($note in $notes) { [void]$lines.Add('- ' + $note) }
}

[void]$lines.Add('')
[void]$lines.Add(('findings: {0}' -f $findings.Count))

[Console]::Out.WriteLine(($lines -join "`n"))
exit 0
