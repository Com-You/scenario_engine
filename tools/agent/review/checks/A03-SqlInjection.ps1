# A03-SqlInjection.ps1 - SQL injection candidate detection (A03)
# Rule: PowerShell 5.1 / UTF-8 BOM
# Safe APIs (intentionally not flagged alone): parameterized Query/Exec with ?,
# SqlParameter / FromSqlInterpolated / EF LINQ — only string-built SQL is Tier2.

function Invoke-A03SqlInjectionCheck {
    param([psobject]$Result)
    $targets = Get-SecurityTargetFiles
    foreach ($rel in $targets) {
        $full = Join-Path (Get-Location) $rel
        $ext = [System.IO.Path]::GetExtension($full).ToLower()
        if ($ext -notin @(".py",".js",".mjs",".cjs",".ts",".tsx",".jsx",".go",".cs")) { continue }
        $text = $null; try { $text = [System.IO.File]::ReadAllText($full, [System.Text.Encoding]::UTF8) } catch { continue }
        # [char]0 を使う: pwsh では IndexOf("`0") が IndexOf("") 相当(0)になり全ファイルを skip する
        if (-not $text -or $text.IndexOf([char]0) -ge 0) { continue }
        $lines = $text -split "`r?`n"

        if ($ext -eq ".go") {
            Invoke-A03GoCheck -Result $Result -Rel $rel -Lines $lines -Text $text
            continue
        }
        if ($ext -eq ".cs") {
            Invoke-A03DotNetCheck -Result $Result -Rel $rel -Lines $lines -Text $text
            continue
        }

        # Python / JS / TS (existing)
        for ($i=0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            $hasSql = $line -match '(?i)\b(SELECT|INSERT|UPDATE|DELETE)\b.*\b(FROM|INTO|SET|WHERE)\b|\bSELECT\b.*\*.*\bFROM\b'
            $hasConcat = $line -match '\+\s*["'']|\+\s*\w+|f["''].*\{.*\}|`.*\$\{.*\}.*`|\.format\(|%s.*%|\bconcat\s*\('
            if ($hasSql -and $hasConcat) {
                Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $rel -Line ($i+1) -Note "SQL keyword + string concat in same line"
            } elseif ($hasSql) {
                $window = ($lines[[Math]::Max(0,$i-1)..[Math]::Min($lines.Count-1,$i+1)] -join " ")
                if ($window -match '\+\s*\w+' -or $window -match 'f["'']') {
                    Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $rel -Line ($i+1) -Note "SQL keyword near string concat (neighbor lines)"
                }
            }
            if ($line -match '".*SELECT.*".*\+.*\w+|''.*SELECT.*''.*\+.*\w+') {
                Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $rel -Line ($i+1) -Note "SELECT string + variable concat"
            }
        }
    }
}

function Invoke-A03GoCheck {
    param([psobject]$Result, [string]$Rel, [string[]]$Lines, [string]$Text)
    # Prefer files that touch database/sql APIs; still flag obvious SQL+concat builds
    $hasDbApi = $Text -match '(?i)\.(Query|QueryContext|QueryRow|QueryRowContext|Exec|ExecContext)\s*\('
    for ($i=0; $i -lt $Lines.Count; $i++) {
        $line = $Lines[$i]
        $hasSql = $line -match '(?i)\b(SELECT|INSERT|UPDATE|DELETE)\b'
        $hasFmt = $line -match 'fmt\.Sprintf'
        $hasConcat = $line -match '"\s*\+|^\s*\w+\s*\+\s*"' -or $line -match '\+\s*"' -or $line -match 'fmt\.Sprintf'
        $windowStart = [Math]::Max(0, $i-3)
        $windowEnd = [Math]::Min($Lines.Count-1, $i+3)
        $window = ($Lines[$windowStart..$windowEnd] -join " ")
        $nearDb = $window -match '(?i)\.(Query|QueryContext|QueryRow|QueryRowContext|Exec|ExecContext)\s*\('

        if ($hasSql -and ($hasFmt -or ($line -match '"\s*\+|\+\s*"')) -and ($hasDbApi -or $nearDb)) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note "Go: SQL keyword + fmt.Sprintf/concat near Query/Exec"
            continue
        }
        # fmt.Sprintf("SELECT ... %s", ...)
        if ($line -match '(?i)fmt\.Sprintf\s*\(' -and $hasSql) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note "Go: fmt.Sprintf with SQL keyword"
            continue
        }
        if ($hasSql -and ($line -match '"\s*\+\s*\w+|\w+\s*\+\s*"' -or $hasFmt)) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note "Go: SQL keyword + string build (fmt.Sprintf/concat)"
        }
    }
}

function Invoke-A03DotNetCheck {
    param([psobject]$Result, [string]$Rel, [string[]]$Lines, [string]$Text)
    $hasSqlApi = $Text -match '(?i)\b(SqlCommand|FromSqlRaw|ExecuteReader|ExecuteNonQuery|ExecuteScalar)\b'
    for ($i=0; $i -lt $Lines.Count; $i++) {
        $line = $Lines[$i]
        # Skip clearly safe interpolated EF
        if ($line -match 'FromSqlInterpolated') { continue }
        $hasSql = $line -match '(?i)\b(SELECT|INSERT|UPDATE|DELETE)\b'
        $hasConcat = $line -match '\+\s*"|"\s*\+|string\.Format\s*\(|string\.Concat\s*\(|\$"[^"]*\{'
        $windowStart = [Math]::Max(0, $i-4)
        $windowEnd = [Math]::Min($Lines.Count-1, $i+4)
        $window = ($Lines[$windowStart..$windowEnd] -join " ")
        if ($window -match 'FromSqlInterpolated') { continue }
        $nearApi = $window -match '(?i)\b(SqlCommand|FromSqlRaw|ExecuteReader|ExecuteNonQuery|ExecuteScalar)\b'

        if ($hasSql -and $hasConcat -and ($hasSqlApi -or $nearApi)) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note ".NET: SQL keyword + concat/Format/interpolation near SqlCommand/FromSqlRaw"
            continue
        }
        if ($hasSql -and $hasConcat) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note ".NET: SQL keyword + string.Format/concat/interpolation"
            continue
        }
        if ($line -match '(?i)SqlCommand\s*\(' -and $hasSql -and ($line -match '\+|string\.Format|\$"')) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note ".NET: SqlCommand with built SQL string"
            continue
        }
        if ($line -match '(?i)FromSqlRaw\s*\(' -and ($line -match '\+|string\.Format|\$"' -or ($hasConcat))) {
            Add-Tier2Candidate -Result $Result -Id "A03-sql-injection" -File $Rel -Line ($i+1) -Note ".NET: FromSqlRaw with string concat"
        }
    }
}
