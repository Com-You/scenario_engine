<#
.SYNOPSIS
  test-discovery.ps1 - Discovery.psm1 の単体テスト(glob・パス封じ込め・再パースポイント・サイズ/バイナリ・git 差分)。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  PowerShell 5.1 対応。作業領域は $env:TEMP に作り、終了時に削除する。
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

function Assert-Seq($name, $got, $want) {
    Assert-Eq $name ((@($got) | ForEach-Object { [string]$_ }) -join '|') ((@($want) | ForEach-Object { [string]$_ }) -join '|')
}

function New-TestDir([string]$Path) {
    New-Item -ItemType Directory -Path $Path -Force | Out-Null
}

function New-TestFile([string]$Path, [string]$Content = 'x = 1') {
    $dir = Split-Path -Parent $Path
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-TestDir $dir }
    [System.IO.File]::WriteAllText($Path, $Content)
}

function New-TestBytesFile([string]$Path, [byte[]]$Bytes) {
    $dir = Split-Path -Parent $Path
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-TestDir $dir }
    [System.IO.File]::WriteAllBytes($Path, $Bytes)
}

function New-TestConfig($Include, $Exclude) {
    return [pscustomobject]@{ Include = @($Include); Exclude = @($Exclude) }
}

function Get-RelativeNames($Result, [string]$Root) {
    # Files (絶対パス) を Root 相対 '/' へ戻して比較しやすくする
    $rootFull = [System.IO.Path]::GetFullPath($Root)
    $sep = [string][System.IO.Path]::DirectorySeparatorChar
    if (-not $rootFull.EndsWith($sep)) { $rootFull += $sep }
    if ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT) {
        $comparison = [System.StringComparison]::OrdinalIgnoreCase
    } else {
        $comparison = [System.StringComparison]::Ordinal
    }
    $names = New-Object System.Collections.Generic.List[string]
    foreach ($file in @($Result.Files)) {
        $full = [System.IO.Path]::GetFullPath([string]$file)
        if ($full.StartsWith($rootFull, $comparison)) {
            $names.Add($full.Substring($rootFull.Length).Replace('\', '/'))
        } else {
            $names.Add($full)
        }
    }
    return ,$names.ToArray()
}

function Invoke-TestGit([string]$Repo, [string[]]$GitArgs) {
    $all = @('-C', $Repo) + $GitArgs
    $raw = & git @all 2>$null
    $code = $LASTEXITCODE
    if ($code -ne 0) {
        throw ("git {0} failed (exit {1}): {2}" -f ($GitArgs -join ' '), $code, (($raw | Out-String).Trim()))
    }
    return @($raw)
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Join-Path $here '../scripts/lib/Discovery.psm1') -Force

$tempBase = [System.IO.Path]::GetTempPath()
$tmpRoot = Join-Path $tempBase ('complexity-discovery-' + [Guid]::NewGuid().ToString('N'))
New-TestDir $tmpRoot
$isWindowsOs = ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT)

try {
    # --- glob / include / exclude ---
    $globRoot = Join-Path $tmpRoot 'glob'
    foreach ($name in @('a.py', 'b.ts', 'docs/readme.md', 'src/deep/b.py', 'node_modules/c.py', 'dist/d.py', 'generated/e.py')) {
        New-TestFile (Join-Path $globRoot $name)
    }
    $cfg = New-TestConfig @('**/*.py') @('**/node_modules/**', '**/dist/**', '**/generated/**')
    $r = Get-TargetFiles -Root $globRoot -Config $cfg
    Assert-Seq 'G1 include/exclude' (Get-RelativeNames $r $globRoot) @('a.py', 'src/deep/b.py')
    Assert-Eq 'G2 skipped empty' ("{0}/{1}/{2}" -f $r.Skipped.TooLarge, $r.Skipped.Binary, $r.Skipped.ReparsePoint) '0/0/0'
    Assert-True 'G3 files are absolute' (@($r.Files | Where-Object { -not [System.IO.Path]::IsPathRooted($_) }).Count -eq 0) ("files=" + ($r.Files -join ','))
    Assert-Eq 'G4 skipped shape' (@($r.Skipped.PSObject.Properties.Name) -join ',') 'TooLarge,Binary,ReparsePoint'

    $rAll = Get-TargetFiles -Root $globRoot -Config (New-TestConfig @() @())
    Assert-Eq 'G5 empty include matches all' @($rAll.Files).Count 7

    $rHash = Get-TargetFiles -Root $globRoot -Config @{ include = @('**/*.py'); exclude = @('**/dist/**', '**/generated/**', '**/node_modules/**') }
    Assert-Seq 'G6 hashtable lowercase config' (Get-RelativeNames $rHash $globRoot) @('a.py', 'src/deep/b.py')

    New-TestFile (Join-Path $globRoot '日本語 空白.py')
    $rJp = Get-TargetFiles -Root $globRoot -Config $cfg
    $jpNames = Get-RelativeNames $rJp $globRoot
    Assert-True 'G7 japanese-space name included' ($jpNames -contains '日本語 空白.py') ("got=" + ($jpNames -join ','))

    # --- -Path の範囲と封じ込め ---
    $rPath = Get-TargetFiles -Root $globRoot -Config $cfg -Path 'src'
    Assert-Seq 'G8 -Path dir' (Get-RelativeNames $rPath $globRoot) @('src/deep/b.py')
    $rPathFile = Get-TargetFiles -Root $globRoot -Config $cfg -Path 'src/deep/b.py'
    Assert-Seq 'G9 -Path file' (Get-RelativeNames $rPathFile $globRoot) @('src/deep/b.py')
    $rPathMulti = Get-TargetFiles -Root $globRoot -Config $cfg -Path 'src', 'a.py'
    Assert-Seq 'G10 -Path multiple' (Get-RelativeNames $rPathMulti $globRoot) @('a.py', 'src/deep/b.py')

    $outsideDir = Join-Path $tmpRoot 'outside'
    New-TestDir $outsideDir
    New-TestFile (Join-Path $outsideDir 'evil.py')
    Assert-ThrowsCode 'G11 -Path outside root' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Get-TargetFiles -Root $globRoot -Config $cfg -Path (Join-Path $outsideDir 'evil.py') }
    Assert-ThrowsCode 'G12 -Path dotdot escape' 'COMPLEXITY_PATH_OUTSIDE_ROOT' { Get-TargetFiles -Root $globRoot -Config $cfg -Path '../outside/evil.py' }
    Assert-ThrowsCode 'G13 -Path missing' 'COMPLEXITY_PATH_INVALID' { Get-TargetFiles -Root $globRoot -Config $cfg -Path 'nope' }
    Assert-ThrowsCode 'G14 missing root' 'COMPLEXITY_PATH_INVALID' { Get-TargetFiles -Root (Join-Path $tmpRoot 'no-such-root') -Config $cfg }

    # --- サイズ上限 (2 MiB) ---
    $sizeRoot = Join-Path $tmpRoot 'size'
    New-TestFile (Join-Path $sizeRoot 'small.py') 'abc'
    New-TestFile (Join-Path $sizeRoot 'exact.py') ('a' * (2MB))
    New-TestFile (Join-Path $sizeRoot 'big.py') ('a' * (2MB + 1))
    $rSize = Get-TargetFiles -Root $sizeRoot -Config (New-TestConfig @('**/*.py') @())
    Assert-Seq 'S1 size limit boundary (exact 2 MiB kept)' (Get-RelativeNames $rSize $sizeRoot) @('exact.py', 'small.py')
    Assert-Eq 'S2 tooLarge count' $rSize.Skipped.TooLarge 1
    Assert-Eq 'S3 tooLarge does not touch binary' $rSize.Skipped.Binary 0

    # --- バイナリ (先頭 8 KiB の NUL) ---
    $binRoot = Join-Path $tmpRoot 'binary'
    New-TestBytesFile (Join-Path $binRoot 'bin.py') ([byte[]]@(0x61, 0x00, 0x62))
    $late = [System.Text.Encoding]::ASCII.GetBytes(('a' * 9000))
    $late[8500] = 0
    New-TestBytesFile (Join-Path $binRoot 'late-nul.py') $late
    New-TestFile (Join-Path $binRoot 'empty.py') ''
    $rBin = Get-TargetFiles -Root $binRoot -Config (New-TestConfig @('**/*.py') @())
    Assert-Seq 'B1 binary excluded, NUL after 8 KiB kept' (Get-RelativeNames $rBin $binRoot) @('empty.py', 'late-nul.py')
    Assert-Eq 'B2 binary count' $rBin.Skipped.Binary 1

    # --- 再パースポイント (ルート外/ルート内の junction を保守的に除外) ---
    if ($isWindowsOs) {
        $jRoot = Join-Path $tmpRoot 'junction'
        $jOutside = Join-Path $tmpRoot 'junction-outside'
        New-TestDir (Join-Path $jRoot 'sub')
        New-TestDir $jOutside
        New-TestFile (Join-Path $jRoot 'ok.py')
        New-TestFile (Join-Path $jRoot 'sub/inner.py')
        New-TestFile (Join-Path $jOutside 'secret.py')
        $linkOutside = Join-Path $jRoot 'link-outside'
        $linkInside = Join-Path $jRoot 'link-inside'
        $made = $true
        try {
            New-Item -ItemType Junction -Path $linkOutside -Target $jOutside -ErrorAction Stop | Out-Null
            New-Item -ItemType Junction -Path $linkInside -Target (Join-Path $jRoot 'sub') -ErrorAction Stop | Out-Null
        } catch {
            $made = $false
        }
        if ($made) {
            $jConfig = New-TestConfig @('**/*.py') @()
            $rJ = Get-TargetFiles -Root $jRoot -Config $jConfig
            Assert-Seq 'J1 junction not followed' (Get-RelativeNames $rJ $jRoot) @('ok.py', 'sub/inner.py')
            Assert-Eq 'J2 both junctions counted' $rJ.Skipped.ReparsePoint 2

            $rJPath = Get-TargetFiles -Root $jRoot -Config $jConfig -Path 'link-outside'
            Assert-Eq 'J3 -Path into junction yields no files' @($rJPath.Files).Count 0
            Assert-Eq 'J4 -Path into junction counted' $rJPath.Skipped.ReparsePoint 1

            $rJFile = Get-TargetFiles -Root $jRoot -Config $jConfig -Path 'link-outside/secret.py'
            Assert-Eq 'J5 file under junction excluded' @($rJFile.Files).Count 0
            Assert-Eq 'J6 file under junction counted' $rJFile.Skipped.ReparsePoint 1
        } else {
            'SKIP: junction cases (junction creation failed)'
        }
    }

    # --- ChangedOnly (一時 git リポジトリ) ---
    $gitAvailable = $null -ne (Get-Command git -CommandType Application -ErrorAction SilentlyContinue)
    if ($gitAvailable) {
        $repo = Join-Path $tmpRoot 'repo'
        New-TestDir $repo
        Invoke-TestGit $repo @('init', '--quiet') | Out-Null
        Invoke-TestGit $repo @('config', 'user.email', 'test@example.com') | Out-Null
        Invoke-TestGit $repo @('config', 'user.name', 'Test User') | Out-Null
        Invoke-TestGit $repo @('config', 'core.autocrlf', 'false') | Out-Null

        New-TestFile (Join-Path $repo 'keep.py')
        New-TestFile (Join-Path $repo 'base.py')
        New-TestFile (Join-Path $repo 'sub/inner.py')
        Invoke-TestGit $repo @('add', '--all') | Out-Null
        Invoke-TestGit $repo @('commit', '--quiet', '-m', 'initial') | Out-Null
        Invoke-TestGit $repo @('tag', 'base') | Out-Null

        New-TestFile (Join-Path $repo 'base.py') 'x = 2'
        New-TestFile (Join-Path $repo 'committed-new.py')
        Invoke-TestGit $repo @('add', '--all') | Out-Null
        Invoke-TestGit $repo @('commit', '--quiet', '-m', 'second') | Out-Null

        New-TestFile (Join-Path $repo 'keep.py') 'x = 3'
        New-TestFile (Join-Path $repo 'sub/inner.py') 'x = 4'
        New-TestFile (Join-Path $repo 'untracked.py')
        New-TestFile (Join-Path $repo 'node_modules/skip.py')
        Remove-Item -LiteralPath (Join-Path $repo 'base.py') -Force

        $gitConfig = New-TestConfig @('**/*.py') @('**/node_modules/**')
        $rGit = Get-TargetFiles -Root $repo -Config $gitConfig -ChangedOnly
        Assert-Seq 'T1 changed-only (HEAD): modified + untracked' (Get-RelativeNames $rGit $repo) @('keep.py', 'sub/inner.py', 'untracked.py')

        $rGitPrev = Get-TargetFiles -Root $repo -Config $gitConfig -ChangedOnly -BaseRef 'base'
        Assert-Seq 'T2 changed-only BaseRef tag' (Get-RelativeNames $rGitPrev $repo) @('committed-new.py', 'keep.py', 'sub/inner.py', 'untracked.py')

        $rGitPath = Get-TargetFiles -Root $repo -Config $gitConfig -ChangedOnly -Path 'sub'
        Assert-Seq 'T3 changed-only + -Path' (Get-RelativeNames $rGitPath $repo) @('sub/inner.py')

        $subRoot = Join-Path $repo 'sub'
        $rGitSub = Get-TargetFiles -Root $subRoot -Config $gitConfig -ChangedOnly
        Assert-Seq 'T4 subdirectory root is root-relative' (Get-RelativeNames $rGitSub $subRoot) @('inner.py')

        $injectionMarker = Join-Path $tmpRoot 'injected-output.txt'
        Assert-ThrowsCode 'T5 BaseRef option injection rejected' 'COMPLEXITY_BASE_REF_INVALID' {
            Get-TargetFiles -Root $repo -Config $gitConfig -ChangedOnly -BaseRef ("--output=" + $injectionMarker)
        }
        Assert-True 'T6 injection target not created' (-not (Test-Path -LiteralPath $injectionMarker)) ("marker exists: " + $injectionMarker)
        Assert-ThrowsCode 'T5b pattern-violating but resolvable BaseRef rejected' 'COMPLEXITY_BASE_REF_INVALID' {
            Get-TargetFiles -Root $repo -Config $gitConfig -ChangedOnly -BaseRef 'HEAD~1'
        }
        Assert-ThrowsCode 'T7 unresolvable BaseRef' 'COMPLEXITY_BASE_REF_INVALID' { Get-TargetFiles -Root $repo -Config $gitConfig -ChangedOnly -BaseRef 'no-such-ref' }
        Assert-ThrowsCode 'T8 non-git ChangedOnly' 'COMPLEXITY_NOT_GIT' { Get-TargetFiles -Root $outsideDir -Config $gitConfig -ChangedOnly }
    } else {
        'SKIP: git cases (git not found)'
    }
} finally {
    if ($isWindowsOs) {
        foreach ($name in @('junction/link-outside', 'junction/link-inside')) {
            $link = Join-Path $tmpRoot $name
            if ([System.IO.Directory]::Exists($link)) {
                try { [System.IO.Directory]::Delete($link) } catch { }
            }
        }
    }
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
