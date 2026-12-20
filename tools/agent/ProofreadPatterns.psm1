# ProofreadPatterns.psm1 — proofread/kakuyomu-post-check/simplified-char-scan common patterns
# Rule: PowerShell 5.1 / UTF-8 BOM
# simplified_char regex: library/harness/content/simplified-chars.txt (single source, Task 032)

function Get-SimplifiedCharsFilePath {
    $candidates = @(
        (Join-Path $PSScriptRoot "simplified-chars.txt"),
        (Join-Path (Split-Path -Parent $PSScriptRoot) "simplified-chars.txt")
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) { return (Resolve-Path -LiteralPath $c).Path }
    }
    return $null
}

function Get-SimplifiedCharClass {
    $path = Get-SimplifiedCharsFilePath
    if (-not $path) {
        throw "simplified-chars.txt not found next to ProofreadPatterns.psm1 (Task 032 single source)"
    }
    $chars = New-Object System.Text.StringBuilder
    foreach ($line in [IO.File]::ReadAllLines($path, [Text.Encoding]::UTF8)) {
        $t = $line.Trim()
        if (-not $t -or $t.StartsWith("#")) { continue }
        [void]$chars.Append($t)
    }
    $raw = $chars.ToString()
    if ($raw.Length -lt 8) {
        throw "simplified-chars.txt is empty or too short: $path"
    }
    return $raw
}

function Get-SimplifiedCharRegex {
    $raw = Get-SimplifiedCharClass
    $safe = $raw.Replace('\', '\\').Replace(']', '\]').Replace('^', '\^').Replace('-', '\-')
    return "[$safe]"
}

function Get-DuplicateCharPattern {
    return @{ Name = "重複字"; Re = "毎々|毎毎|物物|年年|人人|日日|事事|時時|来来"; Category = "A"; Description = "同一文字の連続ミス" }
}
function Get-HalfWidthDatePattern {
    return @{ Name = "半角数字＋年月"; Re = "[0-9]年|[0-9]月"; Category = "A"; Description = "半角数字と年月の混在" }
}
function Get-SimplifiedCharPattern {
    return @{ Name = "簡体字混入"; Re = (Get-SimplifiedCharRegex); Category = "A"; Description = "簡体字・中国句読点（日本語に無い字形）" }
}
function Get-SimilarCharPattern {
    return @{ Name = "同音・字形類似"; Re = "錫びた|錆びた|涌き|湧き"; Category = "A/B"; Description = "字形類似の誤用候補（文脈確認要）" }
}
function Get-InvisibleCharPattern {
    # Zero-width / soft-hyphen etc. Detection-only companion for check-proofread.
    # Includes ZWJ (U+200D): may appear in emoji sequences — reported for human judgment.
    return @{
        Name = "不可視文字"
        Re = "[\u200B-\u200D\uFEFF\u2060\u00AD]"
        Category = "A"
        Description = "ゼロ幅・BOM・ソフトハイフン等(検出のみ。自動削除なし)"
        Invisible = $true
    }
}
function Get-AllProofreadPatterns {
    return @(
        (Get-DuplicateCharPattern)
        (Get-HalfWidthDatePattern)
        (Get-SimplifiedCharPattern)
        (Get-SimilarCharPattern)
        (Get-InvisibleCharPattern)
    )
}

Export-ModuleMember -Function Get-DuplicateCharPattern, Get-HalfWidthDatePattern, Get-SimplifiedCharPattern, Get-SimilarCharPattern, Get-InvisibleCharPattern, Get-AllProofreadPatterns, Get-SimplifiedCharClass, Get-SimplifiedCharRegex, Get-SimplifiedCharsFilePath
