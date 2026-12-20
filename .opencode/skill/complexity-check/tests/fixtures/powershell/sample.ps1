<#
    Fixture for the PowerShell heuristic adapter.
    Contains: script param, function param, if/elseif, foreach, nested if, -and.
#>
param(
    [string]$Mode = "normal"
)

function Get-Status {
    param(
        [int]$Value,
        [switch]$Verbose
    )

    if ($Value -lt 0) {
        return "negative"
    } elseif ($Value -gt 100) {
        return "high"
    }

    foreach ($item in 1..3) {
        if ($Verbose -and $item -eq 2) {
            Write-Output "middle: $item"
        }
    }

    return "ok ($Mode)"
}

Get-Status -Value 5
