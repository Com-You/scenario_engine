# Heuristic.psm1 - complexity-check の PowerShell 近似測定
# 利用者: Adapters / measure-heuristic.ps1
# 依存: PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
# 注意: 結果は近似。すべての finding に Confidence='heuristic' を付ける。

$script:ToolName = 'heuristic-powershell'
$script:Language = 'powershell'

# 分岐点として数える制御キーワード (1 + 分岐点 が cyclomatic)
$script:BranchKeywords = @(
    'if', 'elseif', 'foreach', 'for', 'while', 'switch', 'catch', 'trap', 'do'
)

# 分岐点ではないが制御ブロックとしてネスト深度に数えるキーワード
$script:NestingKeywords = @('else', 'try', 'finally')

# 分岐点として数える演算子。'?' は PS7 の三項と nullable 等の区別が付かないため数えない（過剰計上を避ける）。
$script:DecisionOperators = @('-and', '-or', '&&', '||')

function New-HeuristicFinding {
    # RawFinding を組み立てる。Value は負にしない。
    param(
        [string]$File,
        [int]$Line,
        [string]$Function,
        [string]$Metric,
        [int]$Value,
        [AllowNull()]$Note
    )
    if ($Value -lt 0) { $Value = 0 }
    if ([string]::IsNullOrEmpty($Note)) { $Note = $null }
    return [pscustomobject]@{
        File       = $File
        Line       = $Line
        Function   = $Function
        Metric     = $Metric
        Value      = $Value
        Tool       = $script:ToolName
        Language   = $script:Language
        Confidence = 'heuristic'
        Note       = $Note
    }
}

function Get-HeuristicFunctionRanges {
    <#
    .SYNOPSIS
      function キーワードから本体の { } 対応を求め、関数範囲を返す。
    .DESCRIPTION
      `function` → 名前 → 最初の { を本体開始とし、波括弧の深さで対応する } を探す。
      本体の無い宣言は無視する (解析エラー側で注記される)。
    #>
    param($Tokens)

    $ranges = New-Object System.Collections.Generic.List[object]
    $n = $Tokens.Count

    for ($i = 0; $i -lt $n; $i++) {
        $t = $Tokens[$i]
        if ($t.Type -ne 'Keyword' -or ([string]$t.Content) -ine 'function') { continue }

        $j = $i + 1
        while ($j -lt $n -and ($Tokens[$j].Type -eq 'NewLine' -or $Tokens[$j].Type -eq 'Comment')) { $j++ }
        if ($j -ge $n) { continue }

        $name = [string]$Tokens[$j].Content
        if ([string]::IsNullOrWhiteSpace($name)) { $name = '<anonymous>' }

        # 名前の後、波括弧の外側にある最初の { を本体開始とする。
        $k = $j + 1
        $paren = 0
        $bodyStart = -1
        while ($k -lt $n) {
            $tk = $Tokens[$k]
            $tc = [string]$tk.Content
            if ($tk.Type -eq 'GroupStart') {
                if ($tc -eq '(' -or $tc -eq '@(' -or $tc -eq '[') {
                    $paren++
                } elseif (($tc -eq '{' -or $tc -eq '@{') -and $paren -le 0) {
                    $bodyStart = $k
                    break
                }
            } elseif ($tk.Type -eq 'GroupEnd') {
                if (($tc -eq ')' -or $tc -eq ']') -and $paren -gt 0) { $paren-- }
            } elseif ($tk.Type -eq 'Keyword' -and $tc -ieq 'function') {
                break
            }
            $k++
        }
        if ($bodyStart -lt 0) { continue }

        $depth = 0
        $bodyEnd = -1
        for ($m = $bodyStart; $m -lt $n; $m++) {
            $tm = $Tokens[$m]
            $mc = [string]$tm.Content
            if ($tm.Type -eq 'GroupStart' -and ($mc -eq '{' -or $mc -eq '@{')) {
                $depth++
            } elseif ($tm.Type -eq 'GroupEnd' -and $mc -eq '}') {
                $depth--
                if ($depth -le 0) {
                    $bodyEnd = $m
                    break
                }
            }
        }
        if ($bodyEnd -lt 0) { continue }

        [void]$ranges.Add([pscustomobject]@{
            Name         = $name
            KeywordIndex = $i
            NameIndex    = $j
            BodyStart    = $bodyStart
            BodyEnd      = $bodyEnd
            StartLine    = [int]$t.StartLine
            EndLine      = [int]$Tokens[$bodyEnd].EndLine
        })
    }

    return $ranges.ToArray()
}

function Measure-HeuristicTokenRange {
    <#
    .SYNOPSIS
      トークン範囲の分岐数・認知的複雑度・最大ネスト深度を求める。
    .DESCRIPTION
      制御キーワードに続く { をスタックで追跡する。関数本体・スクリプトブロック・
      ハッシュテーブル (@{) は制御ブロックに数えない。
      認知的複雑度は各分岐点で 1 + 現在の制御ネスト深さを加算する近似。
    #>
    param(
        $Tokens,
        [int]$Start,
        [int]$End,
        $SkipIndexes
    )

    $decisions = 0
    $cognitive = 0
    $controlDepth = 0
    $maxDepth = 0
    $parenDepth = 0
    $pending = $false
    $pendingKeyword = ''
    $justClosedDo = $false
    $stack = New-Object System.Collections.Generic.List[string]

    for ($i = $Start; $i -lt $End; $i++) {
        if ($null -ne $SkipIndexes -and $SkipIndexes.Contains($i)) { continue }

        $t = $Tokens[$i]
        $type = [string]$t.Type
        $content = [string]$t.Content

        if ($type -eq 'NewLine' -or $type -eq 'Comment') { continue }

        # do { } while (...) の末尾 while は新しい分岐点にしない。
        if ($justClosedDo -and $type -eq 'Keyword' -and $content -ieq 'while') {
            $justClosedDo = $false
            $pending = $false
            continue
        }
        $justClosedDo = $false

        if ($type -eq 'GroupStart') {
            if ($content -eq '(' -or $content -eq '@(' -or $content -eq '[') {
                $parenDepth++
            } elseif ($content -eq '{' -or $content -eq '@{') {
                if ($pending -and $parenDepth -le 0) {
                    $kind = 'control'
                    if ($pendingKeyword -eq 'do') { $kind = 'do' }
                    [void]$stack.Add($kind)
                    $controlDepth++
                    if ($controlDepth -gt $maxDepth) { $maxDepth = $controlDepth }
                    $pending = $false
                    $pendingKeyword = ''
                } else {
                    [void]$stack.Add('other')
                }
            }
        } elseif ($type -eq 'GroupEnd') {
            if ($content -eq ')' -or $content -eq ']') {
                if ($parenDepth -gt 0) { $parenDepth-- }
            } elseif ($content -eq '}') {
                if ($stack.Count -gt 0) {
                    $kind = $stack[$stack.Count - 1]
                    $stack.RemoveAt($stack.Count - 1)
                    if ($kind -eq 'control' -or $kind -eq 'do') {
                        if ($controlDepth -gt 0) { $controlDepth-- }
                        if ($kind -eq 'do') { $justClosedDo = $true }
                    }
                }
            }
        } elseif ($type -eq 'Keyword') {
            $kw = $content.ToLowerInvariant()
            if ($script:BranchKeywords -contains $kw) {
                $decisions++
                $cognitive += (1 + $controlDepth)
                $pending = $true
                $pendingKeyword = $kw
            } elseif ($script:NestingKeywords -contains $kw) {
                $pending = $true
                $pendingKeyword = $kw
            }
        } elseif ($type -eq 'Operator') {
            if ($script:DecisionOperators -contains $content) {
                $decisions++
                $cognitive += (1 + $controlDepth)
            }
        } elseif ($type -eq 'StatementSeparator') {
            # 制御キーワードの直後に ; が来た場合は本体が無い (壊れた構文)。
            if ($pending) {
                $pending = $false
                $pendingKeyword = ''
            }
        }
    }

    return [pscustomobject]@{
        Decisions = $decisions
        Cognitive = $cognitive
        MaxDepth  = $maxDepth
    }
}

function Get-HeuristicParenParameterCount {
    # 範囲内の最初の ( ) について、深さ 1 の宣言位置の Variable を数える。
    # 見つからなければ -1。param 内の型・属性・既定値は数えない。
    param($Tokens, [int]$Start, [int]$End)

    $i = $Start
    while ($i -lt $End) {
        $t = $Tokens[$i]
        if ($t.Type -eq 'GroupStart') {
            $c = [string]$t.Content
            if ($c -eq '(') { break }
            if ($c -eq '{' -or $c -eq '@{') { return -1 }
        }
        $i++
    }
    if ($i -ge $End) { return -1 }

    $depth = 0
    $expecting = $true
    $count = 0
    for (; $i -lt $End; $i++) {
        $t = $Tokens[$i]
        if ($t.Type -eq 'GroupStart') {
            $c = [string]$t.Content
            if ($c -eq '(' -or $c -eq '@(' -or $c -eq '[') {
                $depth++
                if ($depth -eq 1) { $expecting = $true }
            }
        } elseif ($t.Type -eq 'GroupEnd') {
            $c = [string]$t.Content
            if ($c -eq ')' -or $c -eq ']') {
                $depth--
                if ($depth -le 0) { break }
            }
        } elseif ($depth -eq 1) {
            if ($t.Type -eq 'Variable' -and $expecting) {
                $count++
                $expecting = $false
            } elseif ($t.Type -eq 'Operator' -and ([string]$t.Content) -eq ',') {
                $expecting = $true
            }
        }
    }
    return $count
}

function Get-HeuristicParameterCount {
    # 関数ヘッダの param(...) / Name(...) から仮引数の個数を求める。
    param($Tokens, $FunctionRange)

    $header = Get-HeuristicParenParameterCount -Tokens $Tokens -Start ($FunctionRange.NameIndex + 1) -End $FunctionRange.BodyStart
    if ($header -ge 0) { return $header }

    $k = $FunctionRange.BodyStart + 1
    while ($k -lt $FunctionRange.BodyEnd) {
        $t = $Tokens[$k]
        if ($t.Type -eq 'NewLine' -or $t.Type -eq 'Comment') { $k++; continue }
        break
    }
    if ($k -lt $FunctionRange.BodyEnd -and $Tokens[$k].Type -eq 'Keyword' -and ([string]$Tokens[$k].Content) -ieq 'param') {
        $body = Get-HeuristicParenParameterCount -Tokens $Tokens -Start ($k + 1) -End $FunctionRange.BodyEnd
        if ($body -ge 0) { return $body }
    }
    return 0
}

function Get-HeuristicFileFindings {
    <#
    .SYNOPSIS
      1 ファイルを解析し RawFinding[] を返す。
    .DESCRIPTION
      トークン化に失敗しても例外にせず、ファイル合計 finding に注記を付けて返す。
    #>
    param([Parameter(Mandatory)][string]$Path)

    $tokens = @()
    $note = $null

    try {
        $code = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
        if ($code.Length -gt 0 -and ([int][char]$code[0]) -eq 0xFEFF) {
            $code = $code.Substring(1)
        }
        $parseErrors = $null
        $tokens = @([System.Management.Automation.PSParser]::Tokenize($code, [ref]$parseErrors))

        $errList = @()
        if ($null -ne $parseErrors) { $errList = @($parseErrors) }
        if ($errList.Count -gt 0) {
            $message = ''
            if ($errList[0].PSObject.Properties['Message']) {
                $message = ([string]$errList[0].Message).Replace("`r", ' ').Replace("`n", ' ').Trim()
            }
            if ($message.Length -gt 200) { $message = $message.Substring(0, 200) + '...' }
            $note = 'parse errors: {0}' -f $errList.Count
            if ($message) { $note = $note + ' (' + $message + ')' }
        }
    } catch {
        $note = 'parse failed: ' + $_.Exception.Message
        return (New-HeuristicFinding -File $Path -Line 1 -Function '<script>' -Metric 'cyclomaticTotal' -Value 0 -Note $note)
    }

    $findings = New-Object System.Collections.Generic.List[object]
    $ranges = @(Get-HeuristicFunctionRanges -Tokens $tokens)
    $functionTotal = 0

    foreach ($range in $ranges) {
        # 入れ子関数の範囲は外側の集計から除外する (二重計上しない)。
        $skip = New-Object 'System.Collections.Generic.HashSet[int]'
        foreach ($other in $ranges) {
            if ($other.KeywordIndex -gt $range.BodyStart -and $other.BodyEnd -lt $range.BodyEnd) {
                for ($x = $other.KeywordIndex; $x -le $other.BodyEnd; $x++) { [void]$skip.Add($x) }
            }
        }

        $metrics = Measure-HeuristicTokenRange -Tokens $tokens -Start ($range.BodyStart + 1) -End $range.BodyEnd -SkipIndexes $skip
        $cyclomatic = 1 + [int]$metrics.Decisions
        $parameters = Get-HeuristicParameterCount -Tokens $tokens -FunctionRange $range

        [void]$findings.Add((New-HeuristicFinding -File $Path -Line $range.StartLine -Function $range.Name -Metric 'cyclomatic' -Value $cyclomatic -Note $note))
        [void]$findings.Add((New-HeuristicFinding -File $Path -Line $range.StartLine -Function $range.Name -Metric 'cognitive' -Value ([int]$metrics.Cognitive) -Note $note))
        [void]$findings.Add((New-HeuristicFinding -File $Path -Line $range.StartLine -Function $range.Name -Metric 'nestingDepth' -Value ([int]$metrics.MaxDepth) -Note $note))
        [void]$findings.Add((New-HeuristicFinding -File $Path -Line $range.StartLine -Function $range.Name -Metric 'length' -Value ([int]($range.EndLine - $range.StartLine + 1)) -Note $note))
        [void]$findings.Add((New-HeuristicFinding -File $Path -Line $range.StartLine -Function $range.Name -Metric 'parameters' -Value $parameters -Note $note))

        $functionTotal += $cyclomatic
    }

    # スクリプト直下: 関数範囲を除いた分岐だけをファイル合計へ足す。
    $scriptSkip = New-Object 'System.Collections.Generic.HashSet[int]'
    foreach ($range in $ranges) {
        for ($x = $range.KeywordIndex; $x -le $range.BodyEnd; $x++) { [void]$scriptSkip.Add($x) }
    }
    $scriptMetrics = Measure-HeuristicTokenRange -Tokens $tokens -Start 0 -End $tokens.Count -SkipIndexes $scriptSkip
    $fileTotal = $functionTotal + [int]$scriptMetrics.Decisions

    [void]$findings.Add((New-HeuristicFinding -File $Path -Line 1 -Function '<script>' -Metric 'cyclomaticTotal' -Value $fileTotal -Note $note))

    return $findings.ToArray()
}

function Measure-PowerShellComplexity {
    <#
    .SYNOPSIS
      .ps1 の複雑度を PSParser のトークンで近似測定する。
    .DESCRIPTION
      関数ごとに cyclomatic / cognitive / nestingDepth / length / parameters を、
      ファイルごとに cyclomaticTotal を RawFinding として返す。
      スクリプト直下の分岐はファイル合計にのみ寄与する。
      解析エラーがあっても続行し、各 finding の Note に注記する。
    .PARAMETER Path
      解析対象の .ps1 ファイル、またはディレクトリ (配下の *.ps1 を再帰列挙)。
    .OUTPUTS
      RawFinding[] (File, Line, Function, Metric, Value, Tool, Language, Confidence, Note)
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string[]]$Path
    )

    $results = New-Object System.Collections.Generic.List[object]

    foreach ($entry in $Path) {
        if ([string]::IsNullOrWhiteSpace($entry)) { continue }
        $full = [System.IO.Path]::GetFullPath($entry)

        if (Test-Path -LiteralPath $full -PathType Container) {
            $files = @(
                Get-ChildItem -LiteralPath $full -Filter '*.ps1' -File -Recurse -ErrorAction SilentlyContinue |
                    Sort-Object -Property FullName
            )
            foreach ($file in $files) {
                foreach ($finding in (Get-HeuristicFileFindings -Path $file.FullName)) {
                    [void]$results.Add($finding)
                }
            }
        } elseif (Test-Path -LiteralPath $full -PathType Leaf) {
            foreach ($finding in (Get-HeuristicFileFindings -Path $full)) {
                [void]$results.Add($finding)
            }
        } else {
            throw ("Path not found: {0}" -f $full)
        }
    }

    $sorted = @($results | Sort-Object -Property File, Line, Function, Metric)
    return $sorted
}

Export-ModuleMember -Function Measure-PowerShellComplexity
