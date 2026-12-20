# Discovery.psm1 - complexity-check の対象ファイル探索・パス安全・git 差分
# 利用者: measure-complexity.ps1 / Report / テスト
# 依存: Common.psm1, PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# エラーコード:
#   COMPLEXITY_NOT_GIT           git が無い、または作業ツリーではない
#   COMPLEXITY_BASE_REF_INVALID  -BaseRef の形式不正、または commit に解決できない
#   COMPLEXITY_GIT_FAILED       git diff / git ls-files の実行失敗
#   COMPLEXITY_PATH_OUTSIDE_ROOT -Path がルート外 (Common の封じ込め)
#   COMPLEXITY_PATH_INVALID     Root / -Path が存在しない
# 設計: docs/design/complexity-check.md「ファイル探索とパス安全」

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop

$script:MaxFileSizeBytes = 2MB
$script:BinarySniffBytes = 8KB
$script:BaseRefPattern = '^[A-Za-z0-9._/-]+$'
$script:IsWindowsPlatform = ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT)

function Get-DiscoveryPathComparer {
    # OS に応じたパス比較規則 (Windows は大小無視)
    if ($script:IsWindowsPlatform) { return [System.StringComparer]::OrdinalIgnoreCase }
    return [System.StringComparer]::Ordinal
}

function Get-DiscoveryStringComparison {
    if ($script:IsWindowsPlatform) { return [System.StringComparison]::OrdinalIgnoreCase }
    return [System.StringComparison]::Ordinal
}

function Get-DiscoveryRegexOptions {
    # glob の照合もパスと同じ規則にする
    if ($script:IsWindowsPlatform) { return [System.Text.RegularExpressions.RegexOptions]::IgnoreCase }
    return [System.Text.RegularExpressions.RegexOptions]::None
}

function Get-DiscoveryConfigValue {
    # Config は PSCustomObject / IDictionary のどちらでもよい (キーは大小無視)
    param($Config, [string]$Name)
    if ($null -eq $Config) { return $null }
    if ($Config -is [System.Collections.IDictionary]) {
        foreach ($key in $Config.Keys) {
            if ([string]$key -ieq $Name) { return $Config[$key] }
        }
        return $null
    }
    foreach ($prop in $Config.PSObject.Properties) {
        if ($prop.Name -ieq $Name) { return $prop.Value }
    }
    return $null
}

function Get-DiscoveryConfigStrings {
    # Config の include / exclude を文字列配列として取り出す (未指定は空)
    param($Config, [string]$Name)
    $value = Get-DiscoveryConfigValue -Config $Config -Name $Name
    $result = New-Object System.Collections.Generic.List[string]
    if ($null -ne $value) {
        foreach ($item in @($value)) {
            if ($null -eq $item) { continue }
            $text = [string]$item
            if (-not [string]::IsNullOrWhiteSpace($text)) { $result.Add($text) }
        }
    }
    return ,$result.ToArray()
}

function ConvertTo-DiscoveryRegexList {
    # glob を 1 回だけ正規表現へ変換する
    param([string[]]$Patterns)
    $options = Get-DiscoveryRegexOptions
    $list = New-Object System.Collections.Generic.List[System.Text.RegularExpressions.Regex]
    foreach ($pattern in @($Patterns)) {
        if ([string]::IsNullOrWhiteSpace($pattern)) { continue }
        $regex = Convert-GlobToRegex -Pattern $pattern
        $list.Add((New-Object System.Text.RegularExpressions.Regex($regex, $options)))
    }
    return ,$list.ToArray()
}

function Test-DiscoveryGlobMatch {
    param([string]$RelativePath, $Regexes)
    foreach ($rx in @($Regexes)) {
        if ($null -eq $rx) { continue }
        if ($rx.IsMatch($RelativePath)) { return $true }
    }
    return $false
}

function Join-DiscoveryPath {
    # Root と '/' 区切り相対パスを結合し、OS の区切りへ正規化する
    param([string]$Root, [string]$Relative)
    return [System.IO.Path]::GetFullPath((Join-Path $Root $Relative))
}

function Get-DiscoveryPathScopes {
    # -Path を封じ込め検証し、ルート相対の範囲 (ファイル/ディレクトリ) へ変換する
    param([string]$Root, [string[]]$Paths)
    $scopes = New-Object System.Collections.Generic.List[object]
    if ($null -eq $Paths -or $Paths.Count -eq 0) {
        $scopes.Add([pscustomobject]@{ Relative = '.'; FullPath = $Root; IsFile = $false })
        return ,$scopes.ToArray()
    }
    foreach ($entry in $Paths) {
        if ([string]::IsNullOrWhiteSpace($entry)) { continue }
        $full = Resolve-ContainedPath -Root $Root -Path $entry
        $isFile = [System.IO.File]::Exists($full)
        $isDir = [System.IO.Directory]::Exists($full)
        if (-not $isFile -and -not $isDir) {
            throw (New-ComplexityError -Code 'COMPLEXITY_PATH_INVALID' -Message ("Path does not exist: '{0}'" -f $full))
        }
        $relative = Get-RelativePathNormalized -Root $Root -Path $full
        $scopes.Add([pscustomobject]@{ Relative = $relative; FullPath = $full; IsFile = $isFile })
    }
    if ($scopes.Count -eq 0) {
        $scopes.Add([pscustomobject]@{ Relative = '.'; FullPath = $Root; IsFile = $false })
    }
    return ,$scopes.ToArray()
}

function Test-DiscoveryInPathScope {
    param([string]$RelativePath, $Scopes)
    if ($null -eq $Scopes -or @($Scopes).Count -eq 0) { return $true }
    $comparison = Get-DiscoveryStringComparison
    foreach ($scope in @($Scopes)) {
        if ($scope.Relative -eq '.') { return $true }
        if ([string]::Equals($RelativePath, $scope.Relative, $comparison)) { return $true }
        if (-not $scope.IsFile -and $RelativePath.StartsWith($scope.Relative + '/', $comparison)) { return $true }
    }
    return $false
}

function Test-DiscoveryContained {
    # 正規化済みパスが RootFull 配下か (解決はしない・字句判定のみ)
    param([string]$RootFull, [string]$PathFull)
    $comparison = Get-DiscoveryStringComparison
    if ($PathFull.Equals($RootFull, $comparison)) { return $true }
    $prefix = $RootFull
    $sep = [string][System.IO.Path]::DirectorySeparatorChar
    if (-not $prefix.EndsWith($sep)) { $prefix += $sep }
    return $PathFull.StartsWith($prefix, $comparison)
}

function Test-DiscoveryReparsePointInPath {
    # ルート配下の祖先 (自身を含む) に ReparsePoint 属性があれば true。
    # リンク先がルート内でも保守的に除外する (Resolve-Path は junction を解決しない)。
    param([string]$Root, [string]$FullPath)
    $relative = Get-RelativePathNormalized -Root $Root -Path $FullPath
    if ($relative -eq '.') { return $false }
    $current = $Root
    foreach ($part in $relative.Split('/')) {
        if (-not $part) { continue }
        $current = Join-Path $current $part
        try {
            $attrs = [System.IO.File]::GetAttributes($current)
        } catch [System.IO.IOException] {
            return $false
        } catch [System.UnauthorizedAccessException] {
            return $false
        }
        if ($attrs -band [System.IO.FileAttributes]::ReparsePoint) { return $true }
    }
    return $false
}

function Test-DiscoveryBinaryFile {
    # 先頭 8 KiB に NUL バイトがあればバイナリ
    param([string]$Path)
    $stream = $null
    try {
        $stream = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
        $buffer = New-Object byte[] $script:BinarySniffBytes
        $read = $stream.Read($buffer, 0, $buffer.Length)
        for ($i = 0; $i -lt $read; $i++) {
            if ($buffer[$i] -eq 0) { return $true }
        }
        return $false
    } finally {
        if ($null -ne $stream) { $stream.Dispose() }
    }
}

function Add-DiscoveryCandidate {
    # glob → サイズ → バイナリの順に判定し、対象を $Files、除外を $Skipped へ計上する
    param(
        [string]$Root,
        [string]$FullPath,
        $IncludeRegexes,
        $ExcludeRegexes,
        $Files,
        $Skipped,
        [switch]$CheckAncestors
    )
    if ($CheckAncestors) {
        if (Test-DiscoveryReparsePointInPath -Root $Root -FullPath $FullPath) {
            $Skipped.ReparsePoint = $Skipped.ReparsePoint + 1
            return
        }
    }
    $relative = Get-RelativePathNormalized -Root $Root -Path $FullPath
    if (@($IncludeRegexes).Count -gt 0) {
        if (-not (Test-DiscoveryGlobMatch -RelativePath $relative -Regexes $IncludeRegexes)) { return }
    }
    if (Test-DiscoveryGlobMatch -RelativePath $relative -Regexes $ExcludeRegexes) { return }
    if (-not [System.IO.File]::Exists($FullPath)) { return }
    if ([System.IO.FileInfo]::new($FullPath).Length -gt $script:MaxFileSizeBytes) {
        $Skipped.TooLarge = $Skipped.TooLarge + 1
        return
    }
    if (Test-DiscoveryBinaryFile -Path $FullPath) {
        $Skipped.Binary = $Skipped.Binary + 1
        return
    }
    if (-not $Files.Contains($relative)) { $Files.Add($relative) }
}

function Find-DiscoveryFiles {
    # 再パースポイントを降りない反復探索 (隠しファイルも対象)
    param(
        [string]$Root,
        [string]$Directory,
        $IncludeRegexes,
        $ExcludeRegexes,
        $Files,
        $Skipped
    )
    $stack = New-Object System.Collections.Stack
    $stack.Push($Directory)
    while ($stack.Count -gt 0) {
        $current = [string]$stack.Pop()
        foreach ($entry in [System.IO.Directory]::EnumerateFileSystemEntries($current)) {
            $attrs = [System.IO.File]::GetAttributes($entry)
            if ($attrs -band [System.IO.FileAttributes]::ReparsePoint) {
                $Skipped.ReparsePoint = $Skipped.ReparsePoint + 1
                continue
            }
            if ($attrs -band [System.IO.FileAttributes]::Directory) {
                $stack.Push($entry)
                continue
            }
            Add-DiscoveryCandidate -Root $Root -FullPath $entry -IncludeRegexes $IncludeRegexes -ExcludeRegexes $ExcludeRegexes -Files $Files -Skipped $Skipped
        }
    }
}

function Invoke-DiscoveryGit {
    # git を配列引数で起動し、終了コードと標準出力行を返す。
    # パス出力を UTF-8 として読むため、実行中だけコンソール出力エンコーディングを切り替える。
    param([string]$GitExe, [string[]]$Arguments)
    $oldEncoding = $null
    try { $oldEncoding = [Console]::OutputEncoding } catch { $oldEncoding = $null }
    $oldEap = $ErrorActionPreference
    $lines = @()
    $exitCode = 1
    try {
        # PS 5.1 は EAP=Stop だと native stderr を終了エラーにするため、実行中だけ Continue にする
        $ErrorActionPreference = 'Continue'
        if ($null -ne $oldEncoding) {
            try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
        }
        $lines = @(& $GitExe @Arguments 2>$null)
        if ($null -ne $LASTEXITCODE) { $exitCode = [int]$LASTEXITCODE } else { $exitCode = 0 }
    } finally {
        $ErrorActionPreference = $oldEap
        if ($null -ne $oldEncoding) {
            try { [Console]::OutputEncoding = $oldEncoding } catch { }
        }
    }
    return [pscustomobject]@{ ExitCode = $exitCode; Lines = $lines }
}

function Get-DiscoveryChangedRelativePaths {
    # git 差分 (ACMR) と未追跡ファイルの和集合を、Root 相対 '/' パスで返す。
    # パスは作業ツリー先頭からの出力なので、Root 配下へフィルタして相対化する。
    param([string]$Root, [string]$BaseRef)

    $gitCommand = Get-Command git -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $gitCommand) {
        throw (New-ComplexityError -Code 'COMPLEXITY_NOT_GIT' -Message 'git executable was not found on PATH.')
    }
    $gitExe = $gitCommand.Source

    $inside = Invoke-DiscoveryGit -GitExe $gitExe -Arguments @('-C', $Root, 'rev-parse', '--is-inside-work-tree')
    if ($inside.ExitCode -ne 0 -or (($inside.Lines -join '').Trim() -ne 'true')) {
        throw (New-ComplexityError -Code 'COMPLEXITY_NOT_GIT' -Message ("Not a git working tree: '{0}'" -f $Root))
    }

    $ref = $BaseRef
    if ([string]::IsNullOrWhiteSpace($ref)) { $ref = 'HEAD' }
    if ($ref.StartsWith('-', [System.StringComparison]::Ordinal) -or $ref -notmatch $script:BaseRefPattern) {
        throw (New-ComplexityError -Code 'COMPLEXITY_BASE_REF_INVALID' -Message ("Invalid BaseRef: '{0}'" -f $ref))
    }
    $verify = Invoke-DiscoveryGit -GitExe $gitExe -Arguments @('-C', $Root, 'rev-parse', '--verify', '--quiet', ($ref + '^{commit}'))
    if ($verify.ExitCode -ne 0) {
        throw (New-ComplexityError -Code 'COMPLEXITY_BASE_REF_INVALID' -Message ("BaseRef cannot be resolved to a commit: '{0}'" -f $ref))
    }

    $top = Invoke-DiscoveryGit -GitExe $gitExe -Arguments @('-C', $Root, 'rev-parse', '--show-toplevel')
    if ($top.ExitCode -ne 0 -or @($top.Lines).Count -lt 1 -or [string]::IsNullOrWhiteSpace([string]$top.Lines[0])) {
        throw (New-ComplexityError -Code 'COMPLEXITY_NOT_GIT' -Message ("Cannot resolve the git work tree root for '{0}'." -f $Root))
    }
    $topLevel = [System.IO.Path]::GetFullPath(([string]$top.Lines[0]).Trim())

    $diff = Invoke-DiscoveryGit -GitExe $gitExe -Arguments @('-c', 'core.quotepath=false', '-C', $topLevel, 'diff', '--name-only', '--diff-filter=ACMR', $ref, '--')
    if ($diff.ExitCode -ne 0) {
        throw (New-ComplexityError -Code 'COMPLEXITY_GIT_FAILED' -Message ("git diff failed for BaseRef '{0}'." -f $ref))
    }
    $untracked = Invoke-DiscoveryGit -GitExe $gitExe -Arguments @('-c', 'core.quotepath=false', '-C', $topLevel, 'ls-files', '--others', '--exclude-standard')
    if ($untracked.ExitCode -ne 0) {
        throw (New-ComplexityError -Code 'COMPLEXITY_GIT_FAILED' -Message 'git ls-files failed.')
    }

    $seen = [System.Collections.Generic.HashSet[string]]::new((Get-DiscoveryPathComparer))
    $result = New-Object System.Collections.Generic.List[string]
    foreach ($line in (@($diff.Lines) + @($untracked.Lines))) {
        if ([string]::IsNullOrWhiteSpace([string]$line)) { continue }
        $candidate = [string]$line
        if ($script:IsWindowsPlatform) { $candidate = $candidate.Replace('\', '/') }
        if ([System.IO.Path]::IsPathRooted($candidate)) { continue }
        $absolute = [System.IO.Path]::GetFullPath((Join-Path $topLevel $candidate))
        if (-not (Test-DiscoveryContained -RootFull $Root -PathFull $absolute)) { continue }
        $relative = Get-RelativePathNormalized -Root $Root -Path $absolute
        if ($seen.Add($relative)) { $result.Add($relative) }
    }
    return ,$result.ToArray()
}

function Get-TargetFiles {
    <#
    .SYNOPSIS
      設定とルートから、安全に検証された対象ファイル一覧と除外集計を作る。
    .DESCRIPTION
      include に一致し exclude に一致しない通常ファイルを列挙する。
      サイズ上限 (2 MiB)・バイナリ (先頭 8 KiB の NUL)・再パースポイント
      (自身または祖先) は除外し、集計を返す。
      -ChangedOnly は git 差分 (--diff-filter=ACMR) と未追跡ファイルの和集合を使う。
      -Path はルート配下に限定され、ルート外は封じ込めエラー。
    .PARAMETER Root
      読み取りの封じ込めルート。
    .PARAMETER Config
      Include / Exclude を持つ設定オブジェクト (PSCustomObject または IDictionary)。
    .PARAMETER Path
      対象を絞るファイル/ディレクトリ (Root 配下)。
    .PARAMETER ChangedOnly
      git の変更ファイルのみに限定する。
    .PARAMETER BaseRef
      差分の基準 (既定 HEAD)。
    .OUTPUTS
      PSCustomObject: Files (絶対パス配列) と
      Skipped = { TooLarge, Binary, ReparsePoint }。
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][AllowNull()]$Config,
        [string[]]$Path,
        [switch]$ChangedOnly,
        [string]$BaseRef = 'HEAD'
    )

    $rootFull = Resolve-ContainedPath -Root $Root -Path '.'
    if (-not [System.IO.Directory]::Exists($rootFull)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_INVALID' -Message ("Root directory does not exist: '{0}'" -f $rootFull))
    }

    $includeRegexes = ConvertTo-DiscoveryRegexList -Patterns (Get-DiscoveryConfigStrings -Config $Config -Name 'Include')
    $excludeRegexes = ConvertTo-DiscoveryRegexList -Patterns (Get-DiscoveryConfigStrings -Config $Config -Name 'Exclude')
    $scopes = Get-DiscoveryPathScopes -Root $rootFull -Paths $Path

    $files = New-Object System.Collections.Generic.List[string]
    $skipped = @{ TooLarge = 0; Binary = 0; ReparsePoint = 0 }

    if ($ChangedOnly) {
        foreach ($relative in (Get-DiscoveryChangedRelativePaths -Root $rootFull -BaseRef $BaseRef)) {
            if (-not (Test-DiscoveryInPathScope -RelativePath $relative -Scopes $scopes)) { continue }
            $full = Join-DiscoveryPath -Root $rootFull -Relative $relative
            Add-DiscoveryCandidate -Root $rootFull -FullPath $full -IncludeRegexes $includeRegexes -ExcludeRegexes $excludeRegexes -Files $files -Skipped $skipped -CheckAncestors
        }
    } else {
        foreach ($scope in $scopes) {
            if ($scope.IsFile) {
                Add-DiscoveryCandidate -Root $rootFull -FullPath $scope.FullPath -IncludeRegexes $includeRegexes -ExcludeRegexes $excludeRegexes -Files $files -Skipped $skipped -CheckAncestors
                continue
            }
            if (Test-DiscoveryReparsePointInPath -Root $rootFull -FullPath $scope.FullPath) {
                $skipped.ReparsePoint = $skipped.ReparsePoint + 1
                continue
            }
            Find-DiscoveryFiles -Root $rootFull -Directory $scope.FullPath -IncludeRegexes $includeRegexes -ExcludeRegexes $excludeRegexes -Files $files -Skipped $skipped
        }
    }

    $sorted = $files.ToArray()
    [Array]::Sort($sorted, [System.StringComparer]::Ordinal)
    $absolute = @($sorted | ForEach-Object { Join-DiscoveryPath -Root $rootFull -Relative $_ })

    return [pscustomobject]@{
        Files = $absolute
        Skipped = [pscustomobject]@{
            TooLarge = [int]$skipped.TooLarge
            Binary = [int]$skipped.Binary
            ReparsePoint = [int]$skipped.ReparsePoint
        }
    }
}

Export-ModuleMember -Function Get-TargetFiles
