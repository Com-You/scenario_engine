<#
.SYNOPSIS
  ドキュメント削除候補の機械列挙と、承認後の機械適用(-Apply)
.DESCRIPTION
  「削除候補ある？」→ 列挙のみ(docs/.doc-cleanup-candidates.json)。
  「削除して」→ -Apply で high+safe-delete を削除(自動では review-only / medium 以下は消さない)。
  -IncludeReviewThenDelete で high の review-then-delete も削除。
  -ExtraPaths で明示パス追加削除可。
.EXAMPLE
  .\check-doc-cleanup.ps1
  .\check-doc-cleanup.ps1 -Apply
  .\check-doc-cleanup.ps1 -Apply -IncludeReviewThenDelete
  .\check-doc-cleanup.ps1 -Apply -ExtraPaths "docs/.doc-freshness.json;import-knowledge/foo-plan"
#>
param(
    [string]$ProjectDir = "",
    [string]$OutPath = "",
    [switch]$Apply,
    [switch]$IncludeReviewThenDelete,
    [string]$ExtraPaths = ""
)

$ErrorActionPreference = "Continue"

if (-not $ProjectDir) {
    $ProjectDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
}
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
Set-Location -LiteralPath $ProjectDir

if (-not $OutPath) { $OutPath = Join-Path $ProjectDir (Join-Path "docs" ".doc-cleanup-candidates.json") }
elseif (-not [System.IO.Path]::IsPathRooted($OutPath)) { $OutPath = Join-Path $ProjectDir $OutPath }

$candidates = New-Object System.Collections.Generic.List[object]
function Add-Cand {
    param(
        [string]$Id,
        [string]$Confidence,
        [string]$Path = "",
        [string]$Also = "",
        [string]$Reason = "",
        [string]$Action = "review-then-delete"
    )
    $script:candidates.Add([pscustomobject]@{
        id = $Id; confidence = $Confidence; path = $Path; also = $Also; reason = $Reason; action = $Action
    })
}

function Get-Rel([string]$full) {
    if ($full.StartsWith($ProjectDir, [System.StringComparison]::OrdinalIgnoreCase)) {
        return $full.Substring($ProjectDir.Length).TrimStart("\", "/").Replace("\", "/")
    }
    return $full.Replace("\", "/")
}

function Get-FullFromRel([string]$rel) {
    $norm = ($rel -replace "/", [IO.Path]::DirectorySeparatorChar).TrimStart("\", "/")
    return Join-Path $ProjectDir $norm
}

function Get-FileSha256([string]$path) {
    try {
        $hash = [System.Security.Cryptography.SHA256]::Create().ComputeHash([System.IO.File]::ReadAllBytes($path))
        return (($hash | ForEach-Object { "{0:x2}" -f $_ }) -join "")
    } catch { return $null }
}

# --- 収集: 走査対象 md ---
$excludeRe = '[\\/](node_modules|\.git|dist|mcp-server|import-knowledge)[\\/]'
$mdFiles = @()
foreach ($d in @("docs", "library", "bootstrap")) {
    $p = Join-Path $ProjectDir $d
    if (Test-Path -LiteralPath $p) {
        $mdFiles += @(Get-ChildItem -LiteralPath $p -Recurse -Filter *.md -File -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -notmatch $excludeRe })
    }
}
foreach ($m in (Get-ChildItem -LiteralPath $ProjectDir -File -Filter *.md -ErrorAction SilentlyContinue)) {
    $mdFiles += $m
}
$mdFiles = @($mdFiles | Sort-Object FullName -Unique)

# --- 1. 生成物 ---
$generatedNames = @(
    ".doc-freshness.json", ".doc-cleanup-candidates.json", ".verify-last.json",
    ".review-all.json", ".review-backend.json", ".review-contract.json",
    ".review-coverage.json", ".review-security.json"
)
$docsDir = Join-Path $ProjectDir "docs"
foreach ($name in $generatedNames) {
    $fp = Join-Path $docsDir $name
    if ($name -eq ".doc-cleanup-candidates.json") { continue }
    if (Test-Path -LiteralPath $fp) {
        Add-Cand -Id "generated-artifact" -Confidence "high" -Path (Get-Rel $fp) `
            -Reason "ローカル生成物(.gitignore 想定)。コミット不要なら削除可" -Action "safe-delete"
    }
}

# --- 2. import-knowledge/*-plan/ ---
$ik = Join-Path $ProjectDir "import-knowledge"
if (Test-Path -LiteralPath $ik) {
    foreach ($dir in (Get-ChildItem -LiteralPath $ik -Directory -ErrorAction SilentlyContinue)) {
        if ($dir.Name -like "*-plan") {
            Add-Cand -Id "stale-plan-copy" -Confidence "high" -Path (Get-Rel $dir.FullName) `
                -Reason "完了済み強化プランの参考コピー。正本は docs/ と library/。再出現時は削除候補" `
                -Action "review-then-delete"
        }
    }
}

# --- 3. 完了済み loop ---
$loopDir = Join-Path $ProjectDir (Join-Path "docs" "loop")
if (Test-Path -LiteralPath $loopDir) {
    foreach ($lf in (Get-ChildItem -LiteralPath $loopDir -Filter *.md -File -ErrorAction SilentlyContinue)) {
        $raw = Get-Content -LiteralPath $lf.FullName -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
        if (-not $raw) { continue }
        if ($raw -match '(?m)^status:\s*done\s*$') {
            Add-Cand -Id "completed-loop-spec" -Confidence "medium" -Path (Get-Rel $lf.FullName) `
                -Reason "loop frontmatter status=done。履歴不要なら削除可" -Action "review-then-delete"
        }
    }
}

# --- 3b. notes鮮度: freshness: dated かつ review-by 到来（見直し候補。削除は人手） ---
$notesDir = Join-Path $ProjectDir (Join-Path "docs" "notes")
if (Test-Path -LiteralPath $notesDir) {
    foreach ($nf in (Get-ChildItem -LiteralPath $notesDir -Filter *.md -File -ErrorAction SilentlyContinue)) {
        $nraw = Get-Content -LiteralPath $nf.FullName -Raw -Encoding UTF8 -ErrorAction SilentlyContinue
        if (-not $nraw) { continue }
        if ($nraw -match '(?m)^freshness:\s*dated\s*$') {
            $mDate = [regex]::Match($nraw, '(?m)^review-by:\s*(\d{4}-\d{2}-\d{2})\s*$')
            $expired = $false
            if ($mDate.Success) {
                try { $expired = ([datetime]$mDate.Groups[1].Value).Date -le (Get-Date).Date } catch { $expired = $false }
            } else {
                $expired = $true
            }
            if ($expired) {
                Add-Cand -Id "notes-review-due" -Confidence "medium" -Path (Get-Rel $nf.FullName) `
                    -Reason "freshness: dated の review-by 到来（または期限なし）。evergreen 化・更新・削除を判断" -Action "review-only"
            }
        }
    }
}

# --- 4. 紛らわしい重複 ---
function Test-ConfusablePair([string]$a, [string]$b) {
    $ra = (Get-Rel $a).Replace("\", "/").ToLowerInvariant()
    $rb = (Get-Rel $b).Replace("\", "/").ToLowerInvariant()
    $na = [IO.Path]::GetFileName($ra); $nb = [IO.Path]::GetFileName($rb)
    if ($na -ne $nb) { return $false }
    if (($ra -eq "docs/$na" -and $rb -eq "docs/notes/$na") -or ($rb -eq "docs/$na" -and $ra -eq "docs/notes/$na")) { return $true }
    return $false
}
$byName = $mdFiles | Group-Object Name | Where-Object { $_.Count -gt 1 }
foreach ($g in $byName) {
    $pairPaths = @($g.Group | ForEach-Object { $_.FullName })
    for ($i = 0; $i -lt $pairPaths.Count; $i++) {
        for ($j = $i + 1; $j -lt $pairPaths.Count; $j++) {
            if (-not (Test-ConfusablePair $pairPaths[$i] $pairPaths[$j])) { continue }
            $h1 = Get-FileSha256 $pairPaths[$i]; $h2 = Get-FileSha256 $pairPaths[$j]
            if ($h1 -and $h2 -and $h1 -eq $h2) {
                Add-Cand -Id "duplicate-content" -Confidence "high" -Path (Get-Rel $pairPaths[$j]) -Also (Get-Rel $pairPaths[$i]) `
                    -Reason "docs 直下と docs/notes で同名・内容一致" -Action "review-then-delete"
            } else {
                Add-Cand -Id "duplicate-name" -Confidence "medium" -Path (Get-Rel $pairPaths[$j]) -Also (Get-Rel $pairPaths[$i]) `
                    -Reason "docs 直下と docs/notes で同名(内容は異なる)。正本を一本化" -Action "review-only"
            }
        }
    }
}
$hashGroups = @{}
foreach ($f in ($mdFiles | Where-Object { $_.FullName -match '[\\/]docs[\\/]' })) {
    $h = Get-FileSha256 $f.FullName
    if (-not $h) { continue }
    if (-not $hashGroups.ContainsKey($h)) { $hashGroups[$h] = New-Object System.Collections.Generic.List[string] }
    $hashGroups[$h].Add($f.FullName)
}
foreach ($h in $hashGroups.Keys) {
    $group = @($hashGroups[$h] | Sort-Object)
    if ($group.Count -lt 2) { continue }
    for ($i = 1; $i -lt $group.Count; $i++) {
        $already = $false
        foreach ($c in $candidates) {
            if ($c.id -eq "duplicate-content" -and ((Get-Rel $group[$i]) -eq $c.path)) { $already = $true; break }
        }
        if ($already) { continue }
        Add-Cand -Id "duplicate-content" -Confidence "high" -Path (Get-Rel $group[$i]) -Also (Get-Rel $group[0]) `
            -Reason "docs 配下で内容ハッシュが完全一致する別パス" -Action "review-then-delete"
    }
}

# --- 5. 孤立 docs ---
$corpusMap = @{}
foreach ($mf in $mdFiles) {
    try {
        $corpusMap[$mf.FullName] = [System.IO.File]::ReadAllText($mf.FullName, [System.Text.Encoding]::UTF8)
    } catch { }
}
$docsMd = @($mdFiles | Where-Object {
    $_.FullName -match '[\\/]docs[\\/]' -and $_.Name -notlike ".*" -and
    $_.FullName -notmatch '[\\/]docs[\\/](spec|design|tasks|adr)[\\/]'
})
foreach ($f in $docsMd) {
    $rel = Get-Rel $f.FullName
    $name = $f.Name
    $relFwd = $rel.Replace("\", "/")
    $mentioned = $false
    foreach ($kv in $corpusMap.GetEnumerator()) {
        if ($kv.Key -eq $f.FullName) { continue }
        $body = $kv.Value
        if (-not $body) { continue }
        if ($body.IndexOf($relFwd, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $mentioned = $true; break }
        $relNoDocs = $relFwd -replace '^docs/', ''
        if ($relNoDocs -ne $relFwd -and $body.IndexOf($relNoDocs, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $mentioned = $true; break }
        if ($relFwd -match '^docs/notes/' -and $body.IndexOf($name, [System.StringComparison]::OrdinalIgnoreCase) -ge 0) { $mentioned = $true; break }
    }
    if (-not $mentioned) {
        $conf = "medium"
        if ($relFwd -match '^docs/REMAINING|^docs/NEXT_SESSION|^docs/cross-platform') { $conf = "low" }
        Add-Cand -Id "orphan-doc" -Confidence $conf -Path $rel `
            -Reason "他の .md から相対パス言及が見つからない(偽陽性あり。索引から消えていないか確認)" -Action "review-only"
    }
}

# --- 列挙 JSON 出力 ---
$byConf = @{
    high   = @($candidates | Where-Object { $_.confidence -eq "high" }).Count
    medium = @($candidates | Where-Object { $_.confidence -eq "medium" }).Count
    low    = @($candidates | Where-Object { $_.confidence -eq "low" }).Count
}
$payload = [ordered]@{
    generatedAt = (Get-Date).ToString("o")
    note        = if ($Apply) { "列挙後に -Apply を実行。既定は high+safe-delete のみ削除。" } else { "自動削除しない。承認後は -Apply を実行。" }
    summary     = [ordered]@{ total = $candidates.Count; high = $byConf.high; medium = $byConf.medium; low = $byConf.low }
    candidates  = @($candidates | ForEach-Object {
        [ordered]@{
            id = $_.id; confidence = $_.confidence; path = $_.path; also = $_.also
            reason = $_.reason; action = $_.action
        }
    })
}

Write-Host ""
Write-Host "=== Doc Cleanup Candidates ===" -ForegroundColor Cyan
$show = @($candidates | Where-Object { $_.confidence -in @("high", "medium") } | Select-Object -First 40)
if ($show.Count -gt 0) {
    $show | Format-Table confidence, id, path, action, reason -AutoSize -Wrap
} else {
    Write-Host "(high/medium 候補なし)"
}
Write-Host ("total: {0}  high: {1}  medium: {2}  low: {3}" -f $candidates.Count, $byConf.high, $byConf.medium, $byConf.low)

# --- Apply ---
$applied = New-Object System.Collections.Generic.List[object]
$applyFailed = 0
if ($Apply) {
    Write-Host ""
    Write-Host "=== Doc Cleanup Apply ===" -ForegroundColor Cyan
    $toDelete = New-Object System.Collections.Generic.List[object]

    foreach ($c in $candidates) {
        $ok = $false
        if ($c.confidence -eq "high" -and $c.action -eq "safe-delete") { $ok = $true }
        elseif ($IncludeReviewThenDelete -and $c.confidence -eq "high" -and $c.action -eq "review-then-delete") { $ok = $true }
        if ($ok -and $c.path) { $toDelete.Add($c) | Out-Null }
    }

    $pathExtras = @()
    if (-not [string]::IsNullOrWhiteSpace($ExtraPaths)) {
        $pathExtras = @($ExtraPaths -split '[;,]' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    }
    foreach ($rawPath in $pathExtras) {
        $dup = $false
        foreach ($t in $toDelete) { if ($t.path -eq $rawPath) { $dup = $true; break } }
        if (-not $dup) {
            $toDelete.Add([pscustomobject]@{
                id = "explicit-path"; confidence = "high"; path = $rawPath; also = ""; reason = "-ExtraPaths 指定"; action = "safe-delete"
            }) | Out-Null
        }
    }

    # path 単位で一意化(先勝ち)
    $seen = @{}
    $unique = New-Object System.Collections.Generic.List[object]
    foreach ($t in $toDelete) {
        $key = ($t.path -replace "\\", "/").ToLowerInvariant()
        if ($seen.ContainsKey($key)) { continue }
        $seen[$key] = $true
        $unique.Add($t) | Out-Null
    }

    if ($unique.Count -eq 0) {
        Write-Host "(適用対象なし: high+safe-delete が無い。-IncludeReviewThenDelete または -ExtraPaths を検討)"
        $applied.Add([pscustomobject]@{ status = "skip"; path = ""; detail = "no targets" }) | Out-Null
    }

    foreach ($t in $unique) {
        $full = Get-FullFromRel $t.path
        # リポジトリ外拒否
        $fullResolved = $null
        try {
            if (Test-Path -LiteralPath $full) {
                $fullResolved = (Resolve-Path -LiteralPath $full).Path
            }
        } catch { }
        if (-not $fullResolved) {
            $applied.Add([pscustomobject]@{ status = "skip"; path = $t.path; detail = "not found" }) | Out-Null
            Write-Host "[skip] $($t.path) (not found)"
            continue
        }
        if (-not $fullResolved.StartsWith($ProjectDir, [StringComparison]::OrdinalIgnoreCase)) {
            $applied.Add([pscustomobject]@{ status = "fail"; path = $t.path; detail = "outside project" }) | Out-Null
            Write-Host "[fail] $($t.path) (outside project)"
            $applyFailed++
            continue
        }
        # library/ 配下の正本は -Paths でも拒否(生成物・import-knowledge・docs のみ)
        $rel = Get-Rel $fullResolved
        if ($rel -match '^(library)[/\\]' -and $rel -notmatch '^library[/\\]mcp-server[/\\]') {
            $applied.Add([pscustomobject]@{ status = "fail"; path = $rel; detail = "refusing to delete library/ source" }) | Out-Null
            Write-Host "[fail] $rel (refusing library/)"
            $applyFailed++
            continue
        }
        try {
            $item = Get-Item -LiteralPath $fullResolved
            if ($item.PSIsContainer) {
                Remove-Item -LiteralPath $fullResolved -Recurse -Force
            } else {
                Remove-Item -LiteralPath $fullResolved -Force
            }
            $applied.Add([pscustomobject]@{ status = "deleted"; path = $rel; detail = $t.id }) | Out-Null
            Write-Host "[deleted] $rel ($($t.id))"
        } catch {
            $applied.Add([pscustomobject]@{ status = "fail"; path = $rel; detail = "$_" }) | Out-Null
            Write-Host "[fail] $rel : $_"
            $applyFailed++
        }
    }
}

$payload["applied"] = @($applied | ForEach-Object {
    [ordered]@{ status = $_.status; path = $_.path; detail = $_.detail }
})

$parent = Split-Path -Parent $OutPath
if ($parent -and -not (Test-Path -LiteralPath $parent)) {
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
}
[System.IO.File]::WriteAllText($OutPath, ($payload | ConvertTo-Json -Depth 6), [System.Text.UTF8Encoding]::new($false))
Write-Host "JSON: $OutPath"

if (-not $Apply) {
    Write-Host "削除は自動では行いません。承認後: powershell -File library/harness/check-doc-cleanup.ps1 -Apply"
    exit 0
}

$delN = @($applied | Where-Object { $_.status -eq "deleted" }).Count
Write-Host ("applied deleted: {0}  failed: {1}" -f $delN, $applyFailed)
if ($applyFailed -gt 0) { exit 1 } else { exit 0 }