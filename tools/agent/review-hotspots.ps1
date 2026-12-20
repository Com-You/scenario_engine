<#
.SYNOPSIS
  review-hotspots.ps1 - Git変更頻度×複雑度のホットスポット検知(警告のみ)。
.DESCRIPTION
  git log の変更頻度(Churn: コミット数・加除行数)と、簡易構文ヒューリスティックの
  複雑度スコア(分岐・ループ・例外等の出現回数)を掛け合わせ、危険度 Tier S/A/B を算出する。
  検知は警告(推奨)に留め、exit code を変えない(ADR-007: architecture/contract 系は警告止まり)。
  既定ゲート(重大のみ)では止まらない。
  言語非依存の正規表現ヒューリスティックのため、厳密な循環的複雑度ではない。
  正確な構造解析が必要な場合は skills/ast-grep を併用すること。
.EXAMPLE
  powershell -File library/harness/review/review-hotspots.ps1 -ProjectDir C:\proj
  powershell -File library/harness/review/review-hotspots.ps1 -ProjectDir C:\proj -SinceDays 180 -TopN 30
.NOTES
  PS5.1 準拠(??・三項演算子なし)。UTF-8 BOM 付き保存。
#>
param(
    [string]$ProjectDir = ".",
    [int]$SinceDays = 90,
    [int]$TopN = 20,
    [string]$JsonOut = "",
    [string]$HtmlOut = "",
    [switch]$Fast
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$scriptStart = Get-Date
$script:RunId = [guid]::NewGuid().ToString("N").Substring(0, 12)

if (-not (Test-Path -LiteralPath $ProjectDir)) { Write-Host "[NG] ProjectDir not found: $ProjectDir" -ForegroundColor Red; exit 2 }
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
Set-Location -LiteralPath $ProjectDir
if (-not $JsonOut) { $JsonOut = Join-Path "docs" ".review-hotspots.json" }
if (-not $HtmlOut) { $HtmlOut = Join-Path "docs" "hotspots.html" }

$scanExts = @(".ps1", ".psm1", ".py", ".js", ".ts", ".tsx", ".jsx", ".mjs", ".cjs", ".cs", ".go", ".rb", ".php", ".java")
$branchWords = @('\bif\b', '\belsif\b', '\belseif\b', '\bswitch\b', '\bfor\b', '\bforeach\b', '\bwhile\b', '\bdo\b', '\bcatch\b', '\bexcept\b', '\brescue\b', '\bcase\b', '\bwhen\b', '&&', '\|\|')

function Get-FileComplexity {
    param([string]$Path)
    try {
        $fi = Get-Item -LiteralPath $Path -ErrorAction Stop
        if ($fi.Length -gt 1048576) { return 0 }
        $text = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    } catch { return 0 }
    $count = 0
    foreach ($pat in $branchWords) {
        try { $count += ([regex]::Matches($text, $pat)).Count } catch { }
    }
    return $count
}

# --- Churn 収集 ---
$churn = @{}
$commitCounts = @{}
$gitOk = $false
try {
    $since = "$SinceDays days ago"
    $raw = & git log ("--since=" + $since) --numstat --format="COMMIT:%H" -- . 2>$null | Out-String
    if ($LASTEXITCODE -eq 0 -and $raw) {
        $gitOk = $true
        $cur = ""
        foreach ($line in ($raw -split "`r?`n")) {
            if ($line -match '^COMMIT:([0-9a-f]+)') { $cur = $Matches[1]; continue }
            $m = [regex]::Match($line, '^(\d+|-)\s+(\d+|-)\s+(.+)$')
            if ($m.Success -and $cur) {
                $f = $m.Groups[3].Value.Trim()
                if (-not $churn.ContainsKey($f)) { $churn[$f] = @{ Lines = 0; Commits = @{} } }
                $a = $m.Groups[1].Value
                $d = $m.Groups[2].Value
                if ($a -ne '-') { $churn[$f].Lines += [int]$a }
                if ($d -ne '-') { $churn[$f].Lines += [int]$d }
                $churn[$f].Commits[$cur] = $true
            }
        }
    }
} catch { $gitOk = $false }

$rows = New-Object System.Collections.ArrayList
foreach ($f in $churn.Keys) {
    $key = "$f"
    $f = ("$f").Trim().Trim('"')
    if ($f -match ' => ') { $f = ($f -split ' => ')[-1].Trim().Trim('"') }
    $ext = ""
    try { $ext = [System.IO.Path]::GetExtension($f).ToLowerInvariant() } catch { continue }
    if (-not $ext) { continue }
    if ($scanExts -notcontains $ext) { continue }
    $full = Join-Path $ProjectDir $f
    $exists = $false
    try { $exists = Test-Path -LiteralPath $full -ErrorAction Stop } catch { $exists = $false }
    if (-not $exists) { continue }
    $entry = $churn[$key]
    if ($null -eq $entry) { continue }
    $commits = $entry.Commits.Count
    $lines = $entry.Lines
    $cx = Get-FileComplexity -Path $full
    $size = 0
    try { $size = (Get-Item -LiteralPath $full -ErrorAction Stop).Length } catch { $size = 0 }
    $score = [double]$commits * (1 + [double]$cx)
    [void]$rows.Add([pscustomobject]@{ File = $f; Commits = $commits; Lines = $lines; Complexity = $cx; Size = $size; Score = $score })
}

$rows = @($rows | Sort-Object -Property Score -Descending)
if ($rows.Count -gt $TopN) { $rows = @($rows | Select-Object -First $TopN) }

# Tier: スコア百分位 (S>=90th, A>=75th, B>=50th)。単一ファイル時は B。
# NOTE(PS5.1): bare New-Object here intermittently yields $null in this script context;
# assigning inside try{} is required (empirically verified). Do not simplify.
$hsList = $null
try { $hsList = New-Object System.Collections.ArrayList -ErrorAction Stop } catch { $hsList = New-Object System.Collections.ArrayList }
for ($i = 0; $i -lt $rows.Count; $i++) {
    $r = $rows[$i]
    $pct = 100.0
    if ($rows.Count -gt 1) { $pct = 100.0 * (1.0 - ([double]$i / [double]$rows.Count)) }
    $tier = "B"
    if ($pct -ge 90) { $tier = "S" } elseif ($pct -ge 75) { $tier = "A" }
    $hsScore = 0.0
    try { $hsScore = [math]::Round([double]$r.Score, 1) } catch { $hsScore = 0.0 }
    $hsItem = [pscustomobject]@{ file = $r.File; tier = $tier; score = $hsScore }
    $hsItem | Add-Member -NotePropertyName churn -NotePropertyValue ("commits={0} lines={1}" -f $r.Commits, $r.Lines)
    $hsItem | Add-Member -NotePropertyName complexity -NotePropertyValue ([int]$r.Complexity)
    $hsItem | Add-Member -NotePropertyName reason -NotePropertyValue ("hotspot tier")
    $hsItem | Add-Member -NotePropertyName reasonDetail -NotePropertyValue ("score {0} (commits={1} lines={2}, complexity={3}). refactor recommended (warning only)" -f $hsScore, $r.Commits, $r.Lines, $r.Complexity)
    $hsItem | Add-Member -NotePropertyName size -NotePropertyValue ([double]$r.Size)
    [void]$hsList.Add($hsItem)
}
$cands = $hsList.ToArray()

$result = [pscustomobject]@{
    tool             = "review-hotspots"
    runId            = $script:RunId
    at               = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    since_days       = $SinceDays
    git_available    = $gitOk
    method           = "churn-commits*(1+complexity-regex). regex heuristic, not strict cyclomatic complexity (see skills/ast-grep for precise analysis)"
    tier1            = @()
    tier2_candidates = @($cands)
}

$outDir = Split-Path -Parent $JsonOut
if ($outDir -and (-not (Test-Path -LiteralPath $outDir))) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
$result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $JsonOut -Encoding UTF8
Write-Host ("[OK] review-hotspots: {0} files ranked (S/A/B warnings only). JSON: {1}" -f $cands.Count, $JsonOut)

# --- HTML scatter (static SVG, file:// OK, no CDN) ---
try {
    $maxX = 1.0
    $maxY = 1.0
    foreach ($c in $cands) {
        $cm = 0
        if ($c.churn -match 'commits=(\d+)') { $cm = [int]$Matches[1] }
        if ($cm -gt $maxX) { $maxX = $cm }
        if ([int]$c.complexity -gt $maxY) { $maxY = [int]$c.complexity }
    }
    $svg = @()
    $svg += '<svg width="760" height="460" style="border:1px solid #ccc;background:#fff">'
    $svg += '<line x1="40" y1="10" x2="40" y2="420" stroke="#999"/><line x1="40" y1="420" x2="750" y2="420" stroke="#999"/>'
    $svg += '<text x="380" y="445" font-size="12" text-anchor="middle">churn (commits)</text>'
    $svg += '<text x="12" y="220" font-size="12" text-anchor="middle" transform="rotate(-90 12,220)">complexity</text>'
    $maxSize = 1.0
    foreach ($c in $cands) { if ([double]$c.size -gt $maxSize) { $maxSize = [double]$c.size } }
    foreach ($c in $cands) {
        $cm = 0
        if ($c.churn -match 'commits=(\d+)') { $cm = [int]$Matches[1] }
        $x = 40 + 690 * ([double]$cm / $maxX)
        $y = 420 - 390 * ([double][int]$c.complexity / $maxY)
        $r = 4 + 14 * ([double]$c.size / $maxSize)
        $col = "#5aa9e6"
        if ($c.tier -eq "S") { $col = "#d90429" } elseif ($c.tier -eq "A") { $col = "#f4a259" }
        $label = $c.file -replace '&', '&amp;' -replace '<', '&lt;' -replace '>', '&gt;'
        $svg += ('<circle cx="{0}" cy="{1}" r="{2}" fill="{3}" opacity="0.7"><title>{4} (tier {5}, score {6})</title></circle>' -f ([math]::Round($x, 1)), ([math]::Round($y, 1)), ([math]::Round($r, 1)), $col, $label, $c.tier, $c.score)
    }
    $svg += '</svg>'
    $rows_html = @()
    foreach ($c in $cands) {
        $rows_html += ('<tr><td>{0}</td><td>{1}</td><td>{2}</td><td>{3}</td><td>{4}</td></tr>' -f $c.tier, $c.file, $c.churn, $c.complexity, $c.score)
    }
    $html = @"
<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><title>hotspots</title></head>
<body style="font-family:sans-serif;max-width:900px;margin:24px">
<h1>code hotspots (churn x complexity)</h1>
<p>method: churn-commits*(1+complexity-regex). warnings only. generated: $((Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))</p>
$($svg -join "`n")
<h2>ranking</h2>
<table border="1" cellpadding="4" cellspacing="0"><tr><th>tier</th><th>file</th><th>churn</th><th>complexity</th><th>score</th></tr>
$($rows_html -join "`n")
</table>
</body></html>
"@
    $htmlDir = Split-Path -Parent $HtmlOut
    if ($htmlDir -and (-not (Test-Path -LiteralPath $htmlDir))) { New-Item -ItemType Directory -Path $htmlDir -Force | Out-Null }
    [System.IO.File]::WriteAllText($HtmlOut, $html, (New-Object System.Text.UTF8Encoding($true)))
    Write-Host ("[OK] hotspots.html: {0}" -f $HtmlOut)
} catch {
    Write-Host ("[WARN] HTML生成をスキップ: {0}" -f $_.Exception.Message) -ForegroundColor Yellow
}

exit 0
