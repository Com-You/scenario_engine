<#
.SYNOPSIS
  test-common.ps1 - Common.psm1 の単体テスト(パス封じ込め・glob・JSON・Windows 引数クォート)。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  PowerShell 5.1 対応。作業領域は一時ディレクトリに作り、終了時に削除する。
#>
$ErrorActionPreference = 'Stop'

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

# MSVCRT (CommandLineToArgvW) 相当の簡易パーサ。クォート結果の往復検証専用。
function ConvertFrom-WindowsCommandLine([string]$CommandLine) {
    $result = New-Object System.Collections.Generic.List[string]
    if ([string]::IsNullOrEmpty($CommandLine)) { return ,$result.ToArray() }
    $i = 0
    while ($true) {
        while ($i -lt $CommandLine.Length -and ($CommandLine[$i] -eq ' ' -or $CommandLine[$i] -eq "`t")) { $i++ }
        if ($i -ge $CommandLine.Length) { break }
        $sb = New-Object System.Text.StringBuilder
        $inQuotes = $false
        while ($i -lt $CommandLine.Length) {
            $ch = $CommandLine[$i]
            if (-not $inQuotes -and ($ch -eq ' ' -or $ch -eq "`t")) { break }
            if ($ch -eq '\') {
                $n = 0
                while ($i -lt $CommandLine.Length -and $CommandLine[$i] -eq '\') { $n++; $i++ }
                if ($i -lt $CommandLine.Length -and $CommandLine[$i] -eq '"') {
                    [void]$sb.Append(('\' * [int][math]::Floor($n / 2)))
                    if (($n % 2) -eq 1) { [void]$sb.Append('"'); $i++ }
                } else {
                    [void]$sb.Append(('\' * $n))
                }
                continue
            }
            if ($ch -eq '"') { $inQuotes = -not $inQuotes; $i++; continue }
            [void]$sb.Append($ch)
            $i++
        }
        $result.Add($sb.ToString())
    }
    return ,$result.ToArray()
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Join-Path $here '../scripts/lib/Common.psm1') -Force

$isWindowsOs = ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT)
$seps = [char[]]@([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
$tempBase = [System.IO.Path]::GetTempPath()
$tmpRoot = Join-Path $tempBase ('complexity-common-' + [Guid]::NewGuid().ToString('N'))
$outsideRoot = Join-Path $tempBase ('complexity-common-outside-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmpRoot -Force | Out-Null
New-Item -ItemType Directory -Path $outsideRoot -Force | Out-Null

try {
    # --- Resolve-ContainedPath: 封じ込め ---
    $inside = Resolve-ContainedPath -Root $tmpRoot -Path 'sub/file.txt' -ForWrite
    Assert-Eq 'P1 inside (ForWrite)' $inside ([System.IO.Path]::GetFullPath((Join-Path $tmpRoot 'sub/file.txt')))

    $existing = Join-Path $tmpRoot 'existing.txt'
    [System.IO.File]::WriteAllText($existing, 'x')
    Assert-Eq 'P1b inside existing file' (Resolve-ContainedPath -Root $tmpRoot -Path 'existing.txt') $existing

    Assert-ThrowsCode 'P2 outside' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Resolve-ContainedPath -Root $tmpRoot -Path (Join-Path $outsideRoot 'evil.txt') }
    Assert-ThrowsCode 'P3 dotdot escape' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Resolve-ContainedPath -Root $tmpRoot -Path '../evil.txt' }
    Assert-ThrowsCode 'P4 UNC' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Resolve-ContainedPath -Root $tmpRoot -Path '\\server\share\evil.txt' }
    Assert-ThrowsCode 'P5 device path' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Resolve-ContainedPath -Root $tmpRoot -Path '\\?\C:\Windows\win.ini' }
    Assert-ThrowsCode 'P6 sibling prefix trap' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Resolve-ContainedPath -Root $tmpRoot -Path ($tmpRoot + 'x\f.txt') }

    $rootItself = Resolve-ContainedPath -Root $tmpRoot -Path '.'
    Assert-Eq 'P7 root itself' $rootItself.TrimEnd($seps) $tmpRoot

    if ($isWindowsOs) {
        $upperRoot = $tmpRoot.ToUpperInvariant()
        $caseResult = Resolve-ContainedPath -Root $upperRoot -Path 'sub/x.txt' -ForWrite
        Assert-Eq 'P8 case-insensitive on Windows' $caseResult ([System.IO.Path]::GetFullPath((Join-Path $upperRoot 'sub/x.txt')))
    } else {
        Assert-ThrowsCode 'P8 case-sensitive off Windows' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Resolve-ContainedPath -Root $tmpRoot -Path ($tmpRoot.ToUpperInvariant() + '/x.txt') }
    }

    # --- Get-RelativePathNormalized ---
    $relFile = Join-Path $tmpRoot 'sub/deep/a.py'
    New-Item -ItemType Directory -Path (Split-Path -Parent $relFile) -Force | Out-Null
    [System.IO.File]::WriteAllText($relFile, 'x')
    Assert-Eq 'R1 relative normalized' (Get-RelativePathNormalized -Root $tmpRoot -Path $relFile) 'sub/deep/a.py'
    Assert-Eq 'R2 same path' (Get-RelativePathNormalized -Root $tmpRoot -Path $tmpRoot) '.'
    Assert-ThrowsCode 'R3 outside' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Get-RelativePathNormalized -Root $tmpRoot -Path (Join-Path $outsideRoot 'x.txt') }

    # --- Convert-GlobToRegex ---
    $globCases = @(
        @{ Pattern = '**/*.py'; Match = @('a.py', 'src/a.py', 'src/deep/a.py'); NoMatch = @('a.ts', 'src/a.pyc') },
        @{ Pattern = 'src/**'; Match = @('src/a.py', 'src/x/y.ts'); NoMatch = @('other/src/a.py', 'srcx/a.py', 'src') },
        @{ Pattern = 'a?c'; Match = @('abc', 'axc'); NoMatch = @('ac', 'a/c', 'abcd') },
        @{ Pattern = '**/node_modules/**'; Match = @('node_modules/a.js', 'a/node_modules/b/c.js'); NoMatch = @('a/node_modules.js', 'node_modulesx/a.js') }
    )
    foreach ($case in $globCases) {
        $regex = Convert-GlobToRegex -Pattern $case.Pattern
        foreach ($s in $case.Match) {
            Assert-True ("G match [{0}] [{1}]" -f $case.Pattern, $s) ([regex]::IsMatch($s, $regex)) "regex=$regex"
        }
        foreach ($s in $case.NoMatch) {
            Assert-True ("G no-match [{0}] [{1}]" -f $case.Pattern, $s) (-not [regex]::IsMatch($s, $regex)) "regex=$regex"
        }
    }

    # --- JSON ---
    $jsonObj = [ordered]@{
        z = 1
        a = @(2, 1)
        m = [ordered]@{ y = 'x'; b = $true }
        n = $null
        jp = '日本語'
    }
    $p1 = Join-Path $tmpRoot 'j1.json'
    $p2 = Join-Path $tmpRoot 'j2.json'
    Write-JsonFileDeterministic -Path $p1 -InputObject $jsonObj
    Write-JsonFileDeterministic -Path $p2 -InputObject $jsonObj
    $b1 = [System.IO.File]::ReadAllBytes($p1)
    $b2 = [System.IO.File]::ReadAllBytes($p2)
    Assert-True 'J1 two writes byte-identical' (([Convert]::ToBase64String($b1)) -ceq ([Convert]::ToBase64String($b2))) 'bytes differ'

    $text = [System.IO.File]::ReadAllText($p1)
    $ia = $text.IndexOf('"a"')
    $im = $text.IndexOf('"m"')
    $in = $text.IndexOf('"n"')
    $iz = $text.IndexOf('"z"')
    Assert-True 'J2 keys sorted ordinal' ($ia -ge 0 -and $ia -lt $im -and $im -lt $in -and $in -lt $iz) $text
    Assert-True 'J3 UTF-8 without BOM' (-not ($b1.Length -ge 3 -and $b1[0] -eq 0xEF -and $b1[1] -eq 0xBB -and $b1[2] -eq 0xBF)) 'BOM found'

    $round = Read-JsonFile -Path $p1
    Assert-Eq 'J4 roundtrip z' $round.z 1
    Assert-Eq 'J5 roundtrip array order' ($round.a -join ',') '2,1'
    Assert-Eq 'J6 roundtrip nested' $round.m.y 'x'
    Assert-Eq 'J7 roundtrip japanese' $round.jp '日本語'

    $p3 = Join-Path $tmpRoot 'j3.json'
    Write-JsonFileDeterministic -Path $p3 -InputObject $round
    $b3 = [System.IO.File]::ReadAllBytes($p3)
    Assert-True 'J8 roundtrip re-serialize byte-identical' (([Convert]::ToBase64String($b1)) -ceq ([Convert]::ToBase64String($b3))) 'bytes differ'

    $bad = Join-Path $tmpRoot 'bad.json'
    [System.IO.File]::WriteAllText($bad, '{ broken')
    Assert-ThrowsCode 'J9 invalid JSON' 'COMPLEXITY_JSON_INVALID' { Read-JsonFile -Path $bad }

    $empty = Join-Path $tmpRoot 'empty-array.json'
    [System.IO.File]::WriteAllText($empty, '[]')
    $emptyResult = Read-JsonFile -Path $empty
    Assert-Eq 'J10 empty array is empty' (@($emptyResult).Count) 0

    # --- ConvertTo-WindowsCommandLine ---
    Assert-Eq 'Q1 space' (ConvertTo-WindowsCommandLine -Arguments @('a b')) '"a b"'
    Assert-Eq 'Q2 tab' (ConvertTo-WindowsCommandLine -Arguments @("a`tb")) "`"a`tb`""
    Assert-Eq 'Q3 quote' (ConvertTo-WindowsCommandLine -Arguments @('a"b')) '"a\"b"'
    Assert-Eq 'Q4 trailing backslash + space' (ConvertTo-WindowsCommandLine -Arguments @('C:\my dir\')) '"C:\my dir\\"'
    Assert-Eq 'Q5 empty' (ConvertTo-WindowsCommandLine -Arguments @('')) '""'
    Assert-Eq 'Q6 japanese' (ConvertTo-WindowsCommandLine -Arguments @('C:\日本語\ファイル.py')) 'C:\日本語\ファイル.py'
    Assert-Eq 'Q7 japanese with space' (ConvertTo-WindowsCommandLine -Arguments @('C:\日本 語\a.py')) '"C:\日本 語\a.py"'
    Assert-Eq 'Q8 plain trailing backslash' (ConvertTo-WindowsCommandLine -Arguments @('C:\dir\')) 'C:\dir\'
    Assert-Eq 'Q9 multiple args' (ConvertTo-WindowsCommandLine -Arguments @('exe', '--flag', 'a b')) 'exe --flag "a b"'
    Assert-Eq 'Q10 backslashes before quote' (ConvertTo-WindowsCommandLine -Arguments @('a\"b')) '"a\\\"b"'
    Assert-Eq 'Q11 empty list' (ConvertTo-WindowsCommandLine -Arguments @()) ''

    $roundtripArgs = @('a b', "a`tb", 'a"b', 'C:\my dir\', '', 'C:\日本語\ファイル.py', 'a\"b', 'plain', 'C:\dir\')
    $commandLine = ConvertTo-WindowsCommandLine -Arguments $roundtripArgs
    $parsed = ConvertFrom-WindowsCommandLine $commandLine
    Assert-Eq 'Q12 roundtrip count' $parsed.Count $roundtripArgs.Count
    for ($i = 0; $i -lt $roundtripArgs.Count; $i++) {
        Assert-Eq ("Q12 roundtrip [{0}]" -f $i) $parsed[$i] $roundtripArgs[$i]
    }

    # --- New-ComplexityError ---
    $ex = New-ComplexityError -Code 'COMPLEXITY_TEST' -Message 'boom'
    Assert-True 'E1 is exception' ($ex -is [System.Exception]) ''
    Assert-Eq 'E2 data code' $ex.Data['Code'] 'COMPLEXITY_TEST'
    Assert-True 'E3 message has code' ($ex.Message.StartsWith('COMPLEXITY_TEST: ')) $ex.Message
    Assert-ThrowsCode 'E4 thrown code' 'COMPLEXITY_TEST' { throw (New-ComplexityError -Code 'COMPLEXITY_TEST' -Message 'x') }
} finally {
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $outsideRoot -Recurse -Force -ErrorAction SilentlyContinue
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
