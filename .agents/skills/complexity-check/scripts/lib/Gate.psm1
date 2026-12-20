# Gate.psm1 - complexity-check の合否判定
# 利用者: measure-complexity.ps1 / Report / テスト
# 依存: Common.psm1, PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# 設計: docs/design/complexity-check.md「ゲート」
# 注意:
#   - 判定順: baseline 不在（gate かつ -NoBaseline 未指定）-> exit 2 /
#             gate かつ error ツール -> exit 1 / gate かつ exact の used 0 件 -> exit 1 /
#             gate かつブロック対象（fail かつ new-or-worse、heuristic は canFail 時のみ）-> exit 1 /
#             それ以外 -> exit 0。
#   - advisory は設定・使い方エラー（例外）以外の合否を返さない（exit 0）。
#   - exit 2（設定・使い方）を exit 1（実行失敗）より優先する。

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop

function Get-GateValue {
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

function Get-GateDecision {
    <#
    .SYNOPSIS
      complexity-check のゲート合否 (exit code + 理由) を返す。
    .DESCRIPTION
      - gate かつ baseline 不在（-NoBaseline 未指定）-> exit 2
      - gate かつ error ツールあり -> exit 1
      - gate かつ exact の used 0 件（-AllowNoTools 未指定）-> exit 1
      - gate かつブロック対象（fail かつ new-or-worse、heuristic は canFail 時のみ）-> exit 1
      - それ以外 -> exit 0
      - advisory は常に exit 0（設定・使い方エラーは例外経由で exit 2）。
      - exit 2 を exit 1 より優先する。
    .OUTPUTS
      PSCustomObject: { ExitCode (int), Reasons (string[]) }
    #>
    [CmdletBinding()]
    param(
        [AllowEmptyCollection()][object[]]$Findings,
        $BaselineComparison,
        [AllowEmptyCollection()][object[]]$ToolResults,
        $Config,
        [ValidateSet('advisory','gate')][string]$Mode = 'advisory',
        [switch]$NoBaseline,
        [switch]$AllowNoTools
    )

    $gate = ($Mode -eq 'gate')

    $allowNoToolsEffective = $false
    if ($AllowNoTools) { $allowNoToolsEffective = $true }
    $configGate = Get-GateValue -Object $Config -Name 'Gate'
    if ($null -ne $configGate) { if ([bool](Get-GateValue -Object $configGate -Name 'AllowNoTools')) { $allowNoToolsEffective = $true } }

    $baselineMissing = $true
    if ($null -ne $BaselineComparison) {
        $baselineMissing = (-not [bool](Get-GateValue -Object $BaselineComparison -Name 'Compared'))
    }

    if ($gate -and (-not $NoBaseline) -and $baselineMissing) {
        return [pscustomobject]@{ ExitCode = 2; Reasons = @('baseline-missing') }
    }

    if (-not $gate) {
        return [pscustomobject]@{ ExitCode = 0; Reasons = @() }
    }

    $hasErrorTool = $false
    $exactUsedCount = 0
    if ($null -ne $ToolResults) {
        foreach ($tool in @($ToolResults)) {
            if ($null -eq $tool) { continue }
            if ([string](Get-GateValue -Object $tool -Name 'Status') -ieq 'error') { $hasErrorTool = $true }
            if (([string](Get-GateValue -Object $tool -Name 'Status') -ieq 'used') -and
                ([string](Get-GateValue -Object $tool -Name 'Confidence') -ieq 'exact')) {
                $exactUsedCount = $exactUsedCount + 1
            }
        }
    }

    if ($hasErrorTool) {
        return [pscustomobject]@{ ExitCode = 1; Reasons = @('tool-error') }
    }

    if (-not $allowNoToolsEffective -and $exactUsedCount -eq 0) {
        return [pscustomobject]@{ ExitCode = 1; Reasons = @('used-zero') }
    }

    $heuristicCanFail = $false
    $heuristicValue = Get-GateValue -Object $Config -Name 'Heuristic'
    if ($null -ne $heuristicValue) { $heuristicCanFail = [bool](Get-GateValue -Object $heuristicValue -Name 'CanFail') }

    $block = $false
    if ($null -ne $Findings) {
        foreach ($finding in @($Findings)) {
            if ($null -eq $finding) { continue }
            if ([string](Get-GateValue -Object $finding -Name 'Level') -ine 'fail') { continue }
            $confidence = [string](Get-GateValue -Object $finding -Name 'Confidence')
            $isExact = ($confidence -ieq 'exact') -or [string]::IsNullOrWhiteSpace($confidence)
            if ((-not $isExact) -and (-not $heuristicCanFail)) { continue }
            if ($NoBaseline) {
                $block = $true
                break
            }
            if ($null -ne $BaselineComparison) {
                $compared = [bool](Get-GateValue -Object $BaselineComparison -Name 'Compared')
                if ($compared) {
                    $newCount = [int](Get-GateValue -Object $BaselineComparison -Name 'New')
                    $worseCount = [int](Get-GateValue -Object $BaselineComparison -Name 'Worse')
                    if (($newCount -gt 0) -or ($worseCount -gt 0)) { $block = $true }
                }
            }
            if ($block) { break }
        }
    }

    if ($block) {
        return [pscustomobject]@{ ExitCode = 1; Reasons = @('fail-new-or-worse') }
    }

    return [pscustomobject]@{ ExitCode = 0; Reasons = @() }
}

Export-ModuleMember -Function Get-GateDecision
