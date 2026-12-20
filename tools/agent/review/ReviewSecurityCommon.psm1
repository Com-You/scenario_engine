# ReviewSecurityCommon.psm1 - common helpers for review-security checks
# Rule: PowerShell 5.1 / UTF-8 BOM

function Get-SecurityTargetFiles {
    $rootLen = (Get-Location).Path.Length + 1
    $files = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
        $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|dist|build|\.next|coverage)(\\|$)'
    } | Where-Object {
        $_.Extension -match '\.(ps1|psm1|psd1|py|js|mjs|cjs|ts|tsx|jsx|json|yaml|yml|toml|ini|cfg|conf|config|xml|env|sql|html|css|vue|svelte|go|java|kt|cs|cpp|c|h|hpp|php|rb|swift|scala|gradle|properties|md|txt)$' -or $_.Name -match 'Dockerfile|Makefile'
    } | ForEach-Object { $_.FullName.Substring($rootLen) } | Where-Object { $_ -notlike "docs\.review-*.json" -and $_ -notlike "docs/.review-*.json" -and $_ -notlike "docs\.verify-last.json" -and $_ -notlike "docs/.verify-last.json" })
    return $files
}

function Search-SecurityPattern {
    param([string]$Pattern, [string]$Id, [string]$Severity, [string]$DetailPrefix, [psobject]$Result)
    $targets = Get-SecurityTargetFiles
    foreach ($rel in $targets) {
        $relNorm = $rel -replace '\\', '/'
        if ($relNorm -match "review-security\.ps1" -and $Id -match "weak-hash") { continue }
        if ($relNorm -match "checks/A02-WeakHash\.ps1" -and $Id -match "weak-hash") { continue }
        if ($relNorm -match "checks/A05-DebugCors\.ps1" -and $Id -match "A05-") { continue }
        # Library-distributed pattern catalogs (Task 031): do not self-hit detectors
        if ($relNorm -match '(^|/)docs/spec/tier-definition\.ya?ml$') { continue }
        if ($relNorm -match '(^|/)docs/templates/') { continue }
        $full = Join-Path (Get-Location) $rel
        if (-not (Test-Path -LiteralPath $full)) { continue }
        $item = Get-Item -LiteralPath $full
        if ($item.Length -gt 1MB) { continue }
        $text = $null
        try { $text = [System.IO.File]::ReadAllText($full, [System.Text.Encoding]::UTF8) } catch { continue }
        # Use [char]0 — under pwsh, IndexOf("`0") can behave like IndexOf("") (returns 0) and skip every file
        if (-not $text -or $text.IndexOf([char]0) -ge 0) { continue }
        $lines = $text -split "`r?`n"
        for ($i=0; $i -lt $lines.Count; $i++) {
            if ($lines[$i] -match $Pattern) {
                Add-Tier1Finding -Result $Result -Id $Id -Severity $Severity -File $rel -Line ($i+1) -Detail ("$DetailPrefix : $($lines[$i].Trim())")
            }
        }
    }
}

function Test-CommandExists {
    param([string]$Cmd)
    return [bool](Get-Command $Cmd -ErrorAction SilentlyContinue)
}

Export-ModuleMember -Function Get-SecurityTargetFiles, Search-SecurityPattern, Test-CommandExists
