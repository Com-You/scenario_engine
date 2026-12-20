<#
.SYNOPSIS
    Assertion / fixture helpers for complexity-check tests (Pester-free).

.DESCRIPTION
    Dot-source from a test script:
        . (Join-Path $PSScriptRoot 'test-helpers.ps1')

    Every helper is self-contained: no dependency on library/harness modules.
    Workspaces and stub tools are always created under $env:TEMP.

.NOTES
    PowerShell 5.1 compatible. This file must keep its UTF-8 BOM.
#>

function Get-TestWorkspaceRoot {
    $root = Join-Path $env:TEMP 'complexity-check-tests'
    if (-not (Test-Path -LiteralPath $root)) {
        New-Item -ItemType Directory -Path $root -Force | Out-Null
    }
    return $root
}

function New-TestWorkspace {
    param(
        [string]$Prefix = 'ws'
    )
    $root = Get-TestWorkspaceRoot
    $dir = Join-Path $root ("{0}-{1}" -f $Prefix, [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
    return $dir
}

function Remove-TestWorkspace {
    param(
        [Parameter(Mandatory = $true)][string]$Path
    )
    if (Test-Path -LiteralPath $Path) {
        Remove-Item -LiteralPath $Path -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Format-AssertValue {
    param([object]$Value)
    if ($null -eq $Value) { return '<null>' }
    try {
        return [string](ConvertTo-Json -InputObject $Value -Compress -Depth 6)
    } catch {
        return [string]$Value
    }
}

function Test-IsAssertComplexValue {
    param([object]$Value)
    return (($Value -is [array]) -or
            ($Value -is [System.Collections.IDictionary]) -or
            ($Value -is [pscustomobject]) -or
            ($Value -is [System.Collections.IEnumerable] -and $Value -isnot [string]))
}

function Assert-Equal {
    param(
        [object]$Actual,
        [object]$Expected,
        [string]$Message = ''
    )
    $complex = (Test-IsAssertComplexValue $Actual) -or (Test-IsAssertComplexValue $Expected)
    if ($complex) {
        $ok = (Format-AssertValue $Actual) -ceq (Format-AssertValue $Expected)
    } else {
        $ok = ($Actual -eq $Expected)
    }
    if (-not $ok) {
        $suffix = if ($Message) { " ($Message)" } else { '' }
        throw ("Assert-Equal failed{0}: expected {1}, actual {2}" -f $suffix, (Format-AssertValue $Expected), (Format-AssertValue $Actual))
    }
    return $true
}

function Assert-NotEqual {
    param(
        [object]$Actual,
        [object]$Expected,
        [string]$Message = ''
    )
    $complex = (Test-IsAssertComplexValue $Actual) -or (Test-IsAssertComplexValue $Expected)
    if ($complex) {
        $ok = (Format-AssertValue $Actual) -cne (Format-AssertValue $Expected)
    } else {
        $ok = ($Actual -ne $Expected)
    }
    if (-not $ok) {
        $suffix = if ($Message) { " ($Message)" } else { '' }
        throw ("Assert-NotEqual failed{0}: both are {1}" -f $suffix, (Format-AssertValue $Actual))
    }
    return $true
}

function Assert-True {
    param(
        [object]$Condition,
        [string]$Message = ''
    )
    if (-not $Condition) {
        $suffix = if ($Message) { ": $Message" } else { '' }
        throw "Assert-True failed$suffix"
    }
    return $true
}

function Assert-False {
    param(
        [object]$Condition,
        [string]$Message = ''
    )
    if ($Condition) {
        $suffix = if ($Message) { ": $Message" } else { '' }
        throw "Assert-False failed$suffix"
    }
    return $true
}

function Assert-Throws {
    param(
        [Parameter(Mandatory = $true)][scriptblock]$ScriptBlock,
        [string]$MessagePattern = $null,
        [string]$Message = ''
    )
    $threw = $false
    $captured = $null
    try {
        & $ScriptBlock | Out-Null
    } catch {
        $threw = $true
        $captured = $_.Exception.Message
    }
    if (-not $threw) {
        $suffix = if ($Message) { ": $Message" } else { '' }
        throw "Assert-Throws failed$suffix (no exception was raised)"
    }
    if ($MessagePattern -and ($captured -notlike $MessagePattern)) {
        throw ("Assert-Throws failed: message '{0}' does not match '{1}'" -f $captured, $MessagePattern)
    }
    return $captured
}

function Assert-FileHasBom {
    param(
        [Parameter(Mandatory = $true)][string]$Path
    )
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "Assert-FileHasBom failed: file not found: $Path"
    }
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    if ($bytes.Length -lt 3 -or $bytes[0] -ne 0xEF -or $bytes[1] -ne 0xBB -or $bytes[2] -ne 0xBF) {
        throw "Assert-FileHasBom failed: no UTF-8 BOM: $Path"
    }
    return $true
}

function Assert-FileContains {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Pattern,
        [string]$Message = ''
    )
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "Assert-FileContains failed: file not found: $Path"
    }
    $text = [System.IO.File]::ReadAllText($Path)
    if ($text -notmatch $Pattern) {
        $suffix = if ($Message) { ": $Message" } else { '' }
        throw "Assert-FileContains failed${suffix}: pattern '$Pattern' not found in $Path"
    }
    return $true
}

function New-StubTool {
    <#
    .SYNOPSIS
        Generate a stub linter tool under a TEMP workspace.

    .DESCRIPTION
        Kinds:
          ok     - returns valid ruff-shaped JSON (a finding with value 2)
          gte    - returns JSON using >= semantics; records argv in <name>.args
          slow   - spawns a child process, sleeps 10s, then returns JSON
          broken - returns unparseable output

        Format 'cmd' writes a Windows .cmd file; Format 'ps1' writes a
        PowerShell stub. Both live under $env:TEMP (never inside the repo).

    .OUTPUTS
        Full path of the generated stub file (string).
    #>
    param(
        [Parameter(Mandatory = $true)]
        [Alias('Type')]
        [ValidateSet('ok', 'gte', 'slow', 'broken')]
        [string]$Kind,
        [ValidateSet('cmd', 'ps1')]
        [string]$Format = 'cmd',
        [string]$Workspace = $null,
        [string]$Name = $null,
        [string]$ArgsLogPath = $null
    )

    if (-not $Workspace) { $Workspace = New-TestWorkspace -Prefix ("stub-" + $Kind) }
    if (-not (Test-Path -LiteralPath $Workspace)) {
        New-Item -ItemType Directory -Path $Workspace -Force | Out-Null
    }
    if (-not $Name) {
        $Name = "stub-$Kind-$Format-" + [Guid]::NewGuid().ToString('N').Substring(0, 8)
    }

    $stubPath = Join-Path $Workspace ("$Name.$Format")
    $payloadPath = Join-Path $Workspace "$Name.json"
    $argsPath = if ($ArgsLogPath) { $ArgsLogPath } else { Join-Path $Workspace "$Name.args" }
    $childPath = Join-Path $Workspace "$Name.childpid"

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $utf8Bom = New-Object System.Text.UTF8Encoding($true)

    $payload = switch ($Kind) {
        'ok' {
            @'
[
  {
    "code": "C901",
    "message": "`simple` is too complex (2 > 10)",
    "filename": "python/simple.py",
    "location": { "row": 2, "column": 5 },
    "end_location": { "row": 5, "column": 5 },
    "fix": null
  }
]
'@
        }
        'gte' {
            @'
[
  {
    "code": "C901",
    "message": "`choose` is too complex (5 >= 2)",
    "filename": "python/complex.py",
    "location": { "row": 2, "column": 5 },
    "end_location": { "row": 9, "column": 5 },
    "fix": null
  }
]
'@
        }
        'slow' {
            @'
[
  {
    "code": "C901",
    "message": "`slow` is too complex (4 > 2)",
    "filename": "python/slow.py",
    "location": { "row": 2, "column": 5 },
    "end_location": { "row": 6, "column": 5 },
    "fix": null
  }
]
'@
        }
        'broken' {
            'this is not json {{{'
        }
    }
    [System.IO.File]::WriteAllText($payloadPath, ($payload + "`n"), $utf8NoBom)

    $payloadEsc = $payloadPath.Replace("'", "''")
    $argsEsc = $argsPath.Replace("'", "''")
    $childEsc = $childPath.Replace("'", "''")

    if ($Format -eq 'cmd') {
        switch ($Kind) {
            'ok' {
                $content = "@echo off`ntype `"$payloadPath`"`nexit /b 0`n"
            }
            'gte' {
                # Quoted set keeps logged args verbatim. A '|' metacharacter must
                # be quoted by the caller (cmd parses it before the batch file).
                $content = "@echo off`nsetlocal EnableDelayedExpansion`nset `"ARGS=%*`"`n> `"$argsPath`" echo(!ARGS!`ntype `"$payloadPath`"`nexit /b 0`n"
            }
            'slow' {
                # Child process + ~10s sleep. The child outlives the stub so a
                # timeout test can verify tree-kill behaviour.
                $content = "@echo off`nstart `"`" /b cmd /c ping -n 20 127.0.0.1 >nul 2>&1`nping -n 11 127.0.0.1 >nul`ntype `"$payloadPath`"`nexit /b 0`n"
            }
            'broken' {
                $content = "@echo off`ntype `"$payloadPath`"`nexit /b 0`n"
            }
        }
        [System.IO.File]::WriteAllText($stubPath, $content, $utf8Bom)
        return $stubPath
    }

    $exeName = if ($PSVersionTable.PSEdition -eq 'Core') { 'pwsh' } else { 'powershell' }
    $exePath = (Get-Command $exeName -ErrorAction SilentlyContinue).Source
    if (-not $exePath) { $exePath = [System.Diagnostics.Process]::GetCurrentProcess().MainModule.FileName }
    $exeEsc = $exePath.Replace("'", "''")

    $logLine = "[System.IO.File]::WriteAllText('$argsEsc', (`$args -join [Environment]::NewLine))"
    switch ($Kind) {
        'ok' {
            $content = @"
param()
$logLine
[System.IO.File]::ReadAllText('$payloadEsc')
exit 0
"@
        }
        'gte' {
            $content = @"
param()
$logLine
[System.IO.File]::ReadAllText('$payloadEsc')
exit 0
"@
        }
        'slow' {
            $content = @"
param()
`$ErrorActionPreference = 'SilentlyContinue'
try {
    `$child = Start-Process -FilePath '$exeEsc' -ArgumentList @('-NoProfile', '-Command', 'Start-Sleep -Seconds 15') -WindowStyle Hidden -PassThru
} catch {
    `$child = Start-Process -FilePath '$exeEsc' -ArgumentList @('-NoProfile', '-Command', 'Start-Sleep -Seconds 15') -PassThru
}
if (`$child) { [System.IO.File]::WriteAllText('$childEsc', [string]`$child.Id) }
Start-Sleep -Seconds 10
[System.IO.File]::ReadAllText('$payloadEsc')
exit 0
"@
        }
        'broken' {
            $content = @"
param()
[System.IO.File]::ReadAllText('$payloadEsc')
exit 0
"@
        }
    }
    [System.IO.File]::WriteAllText($stubPath, ($content + "`n"), $utf8Bom)
    return $stubPath
}
