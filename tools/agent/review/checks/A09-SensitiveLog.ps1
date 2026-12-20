# A09-SensitiveLog.ps1 - sensitive data in logs candidate detection (A09)
# Rule: PowerShell 5.1 / UTF-8 BOM

function Invoke-A09SensitiveLogCheck {
    param([psobject]$Result)
    $targets = Get-SecurityTargetFiles
    foreach ($rel in $targets) {
        $full = Join-Path (Get-Location) $rel
        $text = $null; try { $text = [System.IO.File]::ReadAllText($full, [System.Text.Encoding]::UTF8) } catch { continue }
        if (-not $text) { continue }
        $lines = $text -split "`r?`n"
        for ($i=0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            $isLog = $line -match 'log\(|logger\.(info|debug|warn|error)|console\.log|print\(|System\.out\.println'
            if (-not $isLog) { continue }
            if ($line -match '(?i)(password|passwd|pwd|secret|token|api[_-]?key|auth)') {
                Add-Tier2Candidate -Result $Result -Id "A09-sensitive-log" -File $rel -Line ($i+1) -Note "log arg contains sensitive keyword"
            }
        }
    }
}
