# Common.psm1 - complexity-check の共通プリミティブ
# 利用者: Config / Discovery / Adapters / Normalize / Baseline / Gate / Report
# 依存: PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# 注意: パス比較は Windows では大小無視、他 OS では区別する。

$script:IsWindowsPlatform = ([Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT)

function Get-ComplexityPathComparison {
    # OS に応じたパス比較規則を返す
    if ($script:IsWindowsPlatform) { return [System.StringComparison]::OrdinalIgnoreCase }
    return [System.StringComparison]::Ordinal
}

function Get-NormalizedFullPath {
    # 絶対化・正規化のみ行う(末尾区切りは保持)
    param([Parameter(Mandatory)][string]$Path)
    return [System.IO.Path]::GetFullPath($Path)
}

function Resolve-ComplexityRootPath {
    # Root を絶対化し、末尾区切りを正規化する(ドライブルートは保持)
    param([Parameter(Mandatory)][string]$Root)
    if ([string]::IsNullOrWhiteSpace($Root)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_INVALID' -Message 'Root path is empty.')
    }
    $base = (Get-Location).Path
    if (-not $base) { $base = [Environment]::CurrentDirectory }
    if (-not [System.IO.Path]::IsPathRooted($Root)) { $Root = Join-Path $base $Root }
    $full = Get-NormalizedFullPath -Path $Root
    $seps = [char[]]@([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
    $trimmed = $full.TrimEnd($seps)
    if (-not $trimmed) { return [string][System.IO.Path]::DirectorySeparatorChar }
    if ($trimmed -match '^[A-Za-z]:$') { return $trimmed + [System.IO.Path]::DirectorySeparatorChar }
    return $trimmed
}

function Test-ComplexityUncOrDevicePath {
    # UNC (\\server\share) とデバイスパス (\\?\ / \\.\) を判定する
    param([string]$Path)
    if (-not $Path) { return $false }
    $p = $Path.Replace('/', '\')
    return $p.StartsWith('\\')
}

function Resolve-ContainedPath {
    <#
    .SYNOPSIS
      パスを絶対化・正規化し、Root 配下に収まることを検証する。
    .DESCRIPTION
      相対パスは Root 基準で解決する。UNC・デバイスパス・'..' による脱出は
      COMPLEXITY_PATH_OUTSIDE_ROOT のコード付き例外で拒否する。
      -ForWrite は書き込み先を表し、末尾のディレクトリ区切りを除去する
      (リーフの存在はどちらのモードでも要求しない。呼び出し側が確認する)。
    .OUTPUTS
      System.String (正規化済み絶対パス)
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$Path,
        [switch]$ForWrite
    )
    if ([string]::IsNullOrWhiteSpace($Path)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_INVALID' -Message 'Path is empty.')
    }
    if (Test-ComplexityUncOrDevicePath -Path $Path) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_OUTSIDE_ROOT' -Message ("UNC or device path is not allowed: '{0}'" -f $Path))
    }
    $rootFull = Resolve-ComplexityRootPath -Root $Root
    if (Test-ComplexityUncOrDevicePath -Path $rootFull) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_OUTSIDE_ROOT' -Message ("UNC or device root is not allowed: '{0}'" -f $rootFull))
    }

    $combined = $Path
    if (-not [System.IO.Path]::IsPathRooted($Path)) { $combined = Join-Path $rootFull $Path }
    $childFull = Get-NormalizedFullPath -Path $combined
    if (Test-ComplexityUncOrDevicePath -Path $childFull) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_OUTSIDE_ROOT' -Message ("UNC or device path is not allowed: '{0}'" -f $childFull))
    }

    $sep = [string][System.IO.Path]::DirectorySeparatorChar
    $comparison = Get-ComplexityPathComparison
    $contained = $false
    if ($childFull.Equals($rootFull, $comparison)) {
        $contained = $true
    } else {
        $prefix = $rootFull
        if (-not $prefix.EndsWith($sep)) { $prefix += $sep }
        if ($childFull.StartsWith($prefix, $comparison)) { $contained = $true }
    }
    if (-not $contained) {
        throw (New-ComplexityError -Code 'COMPLEXITY_PATH_OUTSIDE_ROOT' -Message ("Path '{0}' is outside root '{1}'." -f $childFull, $rootFull))
    }

    if ($ForWrite) {
        $seps = [char[]]@([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
        $trimmed = $childFull.TrimEnd($seps)
        if ($trimmed -match '^[A-Za-z]:$') { $childFull = $trimmed + [System.IO.Path]::DirectorySeparatorChar }
        elseif ($trimmed) { $childFull = $trimmed }
    }
    return $childFull
}

function Get-RelativePathNormalized {
    <#
    .SYNOPSIS
      Root から見た相対パスを '/' 区切りで返す。
    .DESCRIPTION
      両パスを絶対化・正規化し、Root 外は COMPLEXITY_PATH_OUTSIDE_ROOT で拒否する。
      同一パスは '.' を返す。
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Root,
        [Parameter(Mandatory)][string]$Path
    )
    $rootFull = Resolve-ComplexityRootPath -Root $Root
    $pathFull = Resolve-ContainedPath -Root $Root -Path $Path
    $seps = [char[]]@([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
    $pathTrimmed = $pathFull.TrimEnd($seps)
    if (-not $pathTrimmed) { $pathTrimmed = $pathFull }

    $comparison = Get-ComplexityPathComparison
    if ($pathTrimmed.Equals($rootFull, $comparison)) { return '.' }

    $relative = $pathTrimmed.Substring($rootFull.Length)
    $relative = $relative.TrimStart($seps)
    if ([System.IO.Path]::DirectorySeparatorChar -ne '/') {
        $relative = $relative.Replace([System.IO.Path]::DirectorySeparatorChar, '/')
    }
    return $relative
}

function Convert-GlobToRegex {
    <#
    .SYNOPSIS
      '/' 区切りの glob を、パス全体に一致する正規表現へ変換する。
    .DESCRIPTION
      '**' は任意階層 ('**/' は 0 個以上のディレクトリ)、'*' は区間内の任意文字、
      '?' は区間内の 1 文字。返り値は '^...$' でアンカー済み。
      大文字小文字の扱いは呼び出し側の照合方法に従う。
    .EXAMPLE
      Convert-GlobToRegex -Pattern '**/*.py'
    #>
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Pattern)

    $p = $Pattern.Replace('\', '/')
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append('^')
    $i = 0
    while ($i -lt $p.Length) {
        $ch = $p[$i]
        if ($ch -eq '*') {
            if (($i + 1) -lt $p.Length -and $p[$i + 1] -eq '*') {
                $i += 2
                if ($i -lt $p.Length -and $p[$i] -eq '/') {
                    [void]$sb.Append('(?:[^/]+/)*')
                    $i++
                } else {
                    [void]$sb.Append('.*')
                }
                continue
            }
            [void]$sb.Append('[^/]*')
        } elseif ($ch -eq '?') {
            [void]$sb.Append('[^/]')
        } else {
            [void]$sb.Append([regex]::Escape([string]$ch))
        }
        $i++
    }
    [void]$sb.Append('$')
    return $sb.ToString()
}

function ConvertTo-JsonStringLiteral {
    # JSON 文字列リテラルへエスケープする(非 ASCII はそのまま = UTF-8 出力)
    param([string]$Value)
    $sb = New-Object System.Text.StringBuilder
    [void]$sb.Append('"')
    foreach ($ch in $Value.ToCharArray()) {
        $code = [int]$ch
        if ($ch -eq '"') { [void]$sb.Append('\"') }
        elseif ($ch -eq '\') { [void]$sb.Append('\\') }
        elseif ($ch -eq "`b") { [void]$sb.Append('\b') }
        elseif ($ch -eq "`f") { [void]$sb.Append('\f') }
        elseif ($ch -eq "`n") { [void]$sb.Append('\n') }
        elseif ($ch -eq "`r") { [void]$sb.Append('\r') }
        elseif ($ch -eq "`t") { [void]$sb.Append('\t') }
        elseif ($code -lt 32) { [void]$sb.Append(('\u{0:x4}' -f $code)) }
        else { [void]$sb.Append($ch) }
    }
    [void]$sb.Append('"')
    return $sb.ToString()
}

function ConvertTo-JsonNumberLiteral {
    # 数値を InvariantCulture で JSON 表記へ変換する
    param($Value)
    $ci = [System.Globalization.CultureInfo]::InvariantCulture
    if ($Value -is [double]) {
        if ([double]::IsNaN($Value) -or [double]::IsInfinity($Value)) {
            throw (New-ComplexityError -Code 'COMPLEXITY_JSON_INVALID' -Message 'NaN/Infinity cannot be serialized to JSON.')
        }
        return $Value.ToString('R', $ci)
    }
    if ($Value -is [single]) {
        $d = [double]$Value
        if ([double]::IsNaN($d) -or [double]::IsInfinity($d)) {
            throw (New-ComplexityError -Code 'COMPLEXITY_JSON_INVALID' -Message 'NaN/Infinity cannot be serialized to JSON.')
        }
        return $d.ToString('R', $ci)
    }
    if ($Value -is [decimal]) { return $Value.ToString($ci) }
    return [System.Convert]::ToString($Value, $ci)
}

function ConvertTo-JsonDeterministicNode {
    # 再帰シリアライザ本体(キーは Ordinal 昇順、配列順は保持)
    param($Value, [int]$Depth, [int]$MaxDepth)
    if ($Depth -gt $MaxDepth) {
        throw (New-ComplexityError -Code 'COMPLEXITY_JSON_INVALID' -Message ("JSON value is nested deeper than {0} levels (possible cycle)." -f $MaxDepth))
    }
    $indent = ' ' * ($Depth * 2)
    $childIndent = ' ' * (($Depth + 1) * 2)

    if ($null -eq $Value) { return 'null' }
    if ($Value -is [bool]) { if ($Value) { return 'true' } return 'false' }
    if ($Value -is [string]) { return (ConvertTo-JsonStringLiteral -Value $Value) }
    if ($Value -is [char]) { return (ConvertTo-JsonStringLiteral -Value ([string]$Value)) }
    if ($Value -is [datetime]) {
        $ci = [System.Globalization.CultureInfo]::InvariantCulture
        return (ConvertTo-JsonStringLiteral -Value ($Value.ToUniversalTime().ToString('o', $ci)))
    }
    if ($Value -is [datetimeoffset]) {
        $ci = [System.Globalization.CultureInfo]::InvariantCulture
        return (ConvertTo-JsonStringLiteral -Value ($Value.ToString('o', $ci)))
    }
    if ($Value -is [guid]) { return (ConvertTo-JsonStringLiteral -Value $Value.ToString()) }
    if ($Value -is [sbyte] -or $Value -is [byte] -or $Value -is [int16] -or $Value -is [uint16] -or
        $Value -is [int] -or $Value -is [uint32] -or $Value -is [long] -or $Value -is [uint64] -or
        $Value -is [single] -or $Value -is [double] -or $Value -is [decimal]) {
        return (ConvertTo-JsonNumberLiteral -Value $Value)
    }

    if ($Value -is [System.Collections.IDictionary]) {
        $keys = New-Object System.Collections.Generic.List[string]
        foreach ($k in $Value.Keys) { $keys.Add([string]$k) }
        $keyArray = $keys.ToArray()
        [Array]::Sort($keyArray, [System.StringComparer]::Ordinal)
        if ($keyArray.Length -eq 0) { return '{}' }
        $lines = foreach ($k in $keyArray) {
            $v = $null
            if ($Value.Contains($k)) { $v = $Value[$k] }
            else {
                foreach ($originalKey in $Value.Keys) {
                    if ([string]$originalKey -ceq $k) { $v = $Value[$originalKey]; break }
                }
            }
            $child = ConvertTo-JsonDeterministicNode -Value $v -Depth ($Depth + 1) -MaxDepth $MaxDepth
            '{0}{1}: {2}' -f $childIndent, (ConvertTo-JsonStringLiteral -Value $k), $child
        }
        return ("{`n" + ($lines -join ",`n") + "`n" + $indent + '}')
    }

    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        $props = @($Value.PSObject.Properties | Where-Object { $_.MemberType -eq 'NoteProperty' -or $_.MemberType -eq 'Property' })
        if ($props.Count -eq 0) { return '{}' }
        $names = [string[]]@($props | ForEach-Object { $_.Name })
        [Array]::Sort($names, [System.StringComparer]::Ordinal)
        $lines = foreach ($n in $names) {
            $child = ConvertTo-JsonDeterministicNode -Value $Value.$n -Depth ($Depth + 1) -MaxDepth $MaxDepth
            '{0}{1}: {2}' -f $childIndent, (ConvertTo-JsonStringLiteral -Value $n), $child
        }
        return ("{`n" + ($lines -join ",`n") + "`n" + $indent + '}')
    }

    if ($Value -is [System.Collections.IEnumerable]) {
        $items = New-Object System.Collections.Generic.List[object]
        foreach ($item in $Value) { $items.Add($item) }
        if ($items.Count -eq 0) { return '[]' }
        $lines = for ($i = 0; $i -lt $items.Count; $i++) {
            $child = ConvertTo-JsonDeterministicNode -Value $items[$i] -Depth ($Depth + 1) -MaxDepth $MaxDepth
            $childIndent + $child
        }
        return ("[`n" + ($lines -join ",`n") + "`n" + $indent + ']')
    }

    # 未知の型は文字列として扱う(列挙名など)
    return (ConvertTo-JsonStringLiteral -Value ([string]$Value))
}

function ConvertTo-JsonDeterministic {
    <#
    .SYNOPSIS
      オブジェクトを決定的な JSON 文字列へ変換する。
    .DESCRIPTION
      オブジェクトのキーは Ordinal 昇順、配列の要素順は入力どおり。
      インデントは 2 スペース、改行は LF。数値は InvariantCulture。
      ファイルへ書く場合は Write-JsonFileDeterministic を使う。
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][AllowNull()]$InputObject,
        [int]$MaxDepth = 64
    )
    return (ConvertTo-JsonDeterministicNode -Value $InputObject -Depth 0 -MaxDepth $MaxDepth)
}

function Read-JsonFile {
    <#
    .SYNOPSIS
      UTF-8 (BOM 有無どちらも可) の JSON ファイルを読み込む。
    .DESCRIPTION
      解析失敗は COMPLEXITY_JSON_INVALID のコード付き例外。
      JSON 配列は 1 つの配列として返す。
    #>
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Path)
    if (-not [System.IO.Path]::IsPathRooted($Path)) { $Path = Join-Path (Get-Location).Path $Path }
    $text = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    if ([string]::IsNullOrWhiteSpace($text)) {
        throw (New-ComplexityError -Code 'COMPLEXITY_JSON_INVALID' -Message ("JSON file is empty: '{0}'" -f $Path))
    }
    try {
        $obj = ConvertFrom-Json -InputObject $text -ErrorAction Stop
    } catch {
        throw (New-ComplexityError -Code 'COMPLEXITY_JSON_INVALID' -Message ("Failed to parse JSON file '{0}': {1}" -f $Path, $_.Exception.Message))
    }
    if ($null -eq $obj) {
        if ($text.Trim() -eq '[]') { return @() }
        return $null
    }
    return ,$obj
}

function Write-JsonFileDeterministic {
    <#
    .SYNOPSIS
      オブジェクトを決定的な JSON として UTF-8 (BOM なし) で書き出す。
    .DESCRIPTION
      ConvertTo-JsonDeterministic と同じ規則。末尾に LF を 1 つ付ける。
      同一オブジェクトを 2 回書くとバイト一致する。
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Path,
        [Parameter(Mandatory)][AllowNull()]$InputObject,
        [int]$MaxDepth = 64
    )
    if (-not [System.IO.Path]::IsPathRooted($Path)) { $Path = Join-Path (Get-Location).Path $Path }
    $text = ConvertTo-JsonDeterministic -InputObject $InputObject -MaxDepth $MaxDepth
    $encoding = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($Path, ($text + "`n"), $encoding)
}

function ConvertTo-WindowsCommandLine {
    <#
    .SYNOPSIS
      引数配列を Windows のコマンドライン文字列へ変換する (MSVCRT 規則)。
    .DESCRIPTION
      ・空白・タブ・引用符を含む引数は二重引用符で囲む。空文字は ""。
      ・引用符は \" としてエスケープし、その直前のバックスラッシュを二重化する。
      ・引用符で囲んだ引数の末尾バックスラッシュは二重化する。
      PowerShell 5.1 の ProcessStartInfo.Arguments 構築用。
    #>
    [CmdletBinding()]
    param([string[]]$Arguments)
    if ($null -eq $Arguments) { return '' }

    $parts = New-Object System.Collections.Generic.List[string]
    foreach ($arg in $Arguments) {
        $value = $arg
        if ($null -eq $value) { $value = '' }
        if ($value.Length -eq 0) {
            $parts.Add('""')
            continue
        }
        if ($value -notmatch '[\s"]') {
            $parts.Add($value)
            continue
        }
        $sb = New-Object System.Text.StringBuilder
        [void]$sb.Append('"')
        $backslashes = 0
        foreach ($ch in $value.ToCharArray()) {
            if ($ch -eq '\') {
                $backslashes++
                continue
            }
            if ($ch -eq '"') {
                [void]$sb.Append(('\' * (2 * $backslashes + 1)))
                [void]$sb.Append('"')
                $backslashes = 0
                continue
            }
            if ($backslashes -gt 0) {
                [void]$sb.Append(('\' * $backslashes))
                $backslashes = 0
            }
            [void]$sb.Append($ch)
        }
        if ($backslashes -gt 0) { [void]$sb.Append(('\' * (2 * $backslashes))) }
        [void]$sb.Append('"')
        $parts.Add($sb.ToString())
    }
    return ($parts -join ' ')
}

function New-ComplexityError {
    <#
    .SYNOPSIS
      コード付きの例外オブジェクトを作る。
    .DESCRIPTION
      メッセージは "<Code>: <Message>"。コードは Exception.Data['Code'] にも入る。
      呼び出し側で `throw (New-ComplexityError ...)` する。
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Code,
        [Parameter(Mandatory)][string]$Message,
        [System.Exception]$InnerException
    )
    $text = '{0}: {1}' -f $Code, $Message
    if ($null -ne $InnerException) {
        $ex = [System.Exception]::new($text, $InnerException)
    } else {
        $ex = [System.Exception]::new($text)
    }
    $ex.Data['Code'] = $Code
    return $ex
}

Export-ModuleMember -Function New-ComplexityError, Resolve-ContainedPath, Get-RelativePathNormalized, Convert-GlobToRegex, Read-JsonFile, ConvertTo-JsonDeterministic, Write-JsonFileDeterministic, ConvertTo-WindowsCommandLine
