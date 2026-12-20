<#
.SYNOPSIS
  ドキュメント鮮度の機械検査(リンク・ハブ突合・残骸マーカー)
.DESCRIPTION
  「ドキュメントが陳腐化していないか」指示向けのワンコマンド検査。
  context-audit で拡大リンク検査し、CATALOG双方向 / structure / README 突合と
  残骸マーカー候補を列挙して docs/.doc-freshness.json に要約する。
  終了コード: NG>=1 なら 1、それ以外 0(マーカーのみでは落とさない)。
.EXAMPLE
  .\check-doc-freshness.ps1
  .\check-doc-freshness.ps1 -ProjectDir C:\path\to\library-root
  .\check-doc-freshness.ps1 -SkipMarkers -OutPath docs\.doc-freshness.json
#>
param(
    [string]$ProjectDir = "",
    [string]$OutPath = "",
    [switch]$SkipLinks,
    [switch]$SkipMarkers,
    [switch]$SkipHub
)

$ErrorActionPreference = "Continue"

if (-not $ProjectDir) {
    $ProjectDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
}
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
Set-Location -LiteralPath $ProjectDir

if (-not $OutPath) { $OutPath = Join-Path $ProjectDir (Join-Path "docs" ".doc-freshness.json") }
elseif (-not [System.IO.Path]::IsPathRooted($OutPath)) { $OutPath = Join-Path $ProjectDir $OutPath }

$checks = New-Object System.Collections.Generic.List[object]
function Add-Check {
    param([string]$Id, [string]$Severity, [string]$Source = "", [string]$Target = "", [string]$Detail = "")
    $script:checks.Add([pscustomobject]@{
        id = $Id; severity = $Severity; source = $Source; target = $Target; detail = $Detail
    })
}

$common = Join-Path $ProjectDir (Join-Path "library" (Join-Path "harness" (Join-Path "lib" "Common.psm1")))
if (Test-Path -LiteralPath $common) { Import-Module $common -Force }
$PwshExe = if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { Get-PwshExecutable } else {
    if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" }
}

# --- 1. リンク検査(context-audit 再利用) ---
if (-not $SkipLinks) {
    $audit = Join-Path $ProjectDir (Join-Path "library" (Join-Path "harness" "context-audit.ps1"))
    if (-not (Test-Path -LiteralPath $audit)) {
        $auditAlt = Join-Path $ProjectDir (Join-Path "scripts" "context-audit.ps1")
        if (Test-Path -LiteralPath $auditAlt) { $audit = $auditAlt }
    }
    $tmpJson = Join-Path ([System.IO.Path]::GetTempPath()) ("doc-freshness-audit-" + [guid]::NewGuid().ToString("n") + ".json")
    $rulesPath = if (Test-Path -LiteralPath (Join-Path $ProjectDir (Join-Path "library" "rules"))) { "library/rules" } elseif (Test-Path -LiteralPath (Join-Path $ProjectDir ".agents\rules")) { ".agents/rules" } else { "rules" }
    # mcp-server は上流テンプレの docs/*.md 参照が多くノイズになるため除外
    $extra = "library/skills;library/phases;library/doc-templates;library/domain;library/rules;library/adapters;library/harness;docs;bootstrap"
    if (-not (Test-Path -LiteralPath (Join-Path $ProjectDir "library"))) { $extra = "docs;bootstrap" }
    & $PwshExe -NoProfile -ExecutionPolicy Bypass -File $audit `
        -ProjectDir $ProjectDir -RulesPath $rulesPath `
        -ExtraScanDirs $extra -IncludeRootMarkdown -JsonOut $tmpJson | Out-Null
    if (Test-Path -LiteralPath $tmpJson) {
        try {
            $auditRows = Get-Content -LiteralPath $tmpJson -Raw -Encoding UTF8 | ConvertFrom-Json
            foreach ($row in @($auditRows)) {
                if ($row.severity -eq "OK") { continue }
                $id = if ($row.check -eq "参照切れ") { "broken-link" } else { "context-audit" }
                Add-Check -Id $id -Severity $row.severity -Source $row.check -Detail $row.detail
            }
        } catch {
            Add-Check -Id "context-audit" -Severity "WARN" -Detail "audit JSON の読取に失敗: $_"
        }
        Remove-Item -LiteralPath $tmpJson -Force -ErrorAction SilentlyContinue
    } else {
        Add-Check -Id "context-audit" -Severity "WARN" -Detail "context-audit の JsonOut が生成されなかった"
    }
}

# --- 2. ハブ突合 ---
$catalogPath = Join-Path $ProjectDir "CATALOG.md"
$readmePath = Join-Path $ProjectDir "README.md"
$structurePath = Join-Path $ProjectDir (Join-Path "library" "structure.json")
if (-not (Test-Path -LiteralPath $structurePath)) {
    $structurePath = Join-Path $ProjectDir "structure.json"
}

if (-not $SkipHub) {
    $catalog = ""
    if (Test-Path -LiteralPath $catalogPath) {
        $catalog = Get-Content -LiteralPath $catalogPath -Raw -Encoding UTF8
    } else {
        Add-Check -Id "catalog-missing" -Severity "NG" -Target "CATALOG.md" -Detail "CATALOG.md が無い"
    }

    $libRoot = Join-Path $ProjectDir "library"
    if (-not (Test-Path -LiteralPath $libRoot)) { $libRoot = $ProjectDir }

    foreach ($cat in @("phases", "skills")) {
        $base = Join-Path $libRoot $cat
        if (-not (Test-Path -LiteralPath $base)) { continue }
        foreach ($dir in (Get-ChildItem -LiteralPath $base -Directory -ErrorAction SilentlyContinue)) {
            $label = "$cat/$($dir.Name)"
            if ($catalog -and ($catalog -notmatch [regex]::Escape($label))) {
                Add-Check -Id "catalog-missing-entry" -Severity "WARN" -Source $label -Detail "CATALOG.md に記載がない"
            }
        }
    }
    $tplDir = Join-Path $libRoot "doc-templates"
    if (Test-Path -LiteralPath $tplDir) {
        foreach ($tpl in (Get-ChildItem -LiteralPath $tplDir -File -ErrorAction SilentlyContinue)) {
            if ($catalog -and ($catalog -notmatch [regex]::Escape($tpl.Name))) {
                Add-Check -Id "catalog-missing-entry" -Severity "WARN" -Source "doc-templates/$($tpl.Name)" -Detail "CATALOG.md に記載がない"
            }
        }
    }
    $rulesDir = if (Test-Path -LiteralPath (Join-Path $libRoot ".agents\rules")) { Join-Path $libRoot ".agents\rules" } else { Join-Path $libRoot "rules" }
    if (Test-Path -LiteralPath $rulesDir) {
        foreach ($r in (Get-ChildItem -LiteralPath $rulesDir -Filter *.md -File -ErrorAction SilentlyContinue)) {
            $label = "rules/$($r.Name)"
            if ($catalog -and ($catalog -notmatch [regex]::Escape($label))) {
                Add-Check -Id "catalog-missing-entry" -Severity "WARN" -Source $label -Detail "CATALOG.md に記載がない"
            }
        }
    }
    $harnessMust = @(
        "verify.ps1", "context-audit.ps1", "check-doc-freshness.ps1", "simplified-char-scan.ps1",
        "loop-runner.ps1", "scan-secrets.ps1", "compare-distribution.ps1",
        "lib/Common.psm1", "tests/run-tests.ps1"
    )
    # skill 配下に正本が移設された harness ファイル (skill-scripts-colocation)。
    # 正本は skills/<name>/scripts/ にあり、配布先 tools/agent/* は維持される。
    $harnessRelocated = @(
        @{ Label = "skills/agent-usage/scripts/session-brief.ps1"; Rel = "skills/agent-usage/scripts/session-brief.ps1" }
    )
    foreach ($h in $harnessMust) {
        $hPath = Join-Path $libRoot (Join-Path "harness" ($h -replace "/", [IO.Path]::DirectorySeparatorChar))
        $label = "harness/" + ($h -replace "\\", "/")
        if (-not (Test-Path -LiteralPath $hPath)) {
            if ($h -eq "check-doc-freshness.ps1") { continue }
            Add-Check -Id "harness-missing" -Severity "NG" -Target $label -Detail "ファイルが存在しない"
            continue
        }
        if ($catalog -and ($catalog -notmatch [regex]::Escape($label))) {
            Add-Check -Id "catalog-missing-entry" -Severity "WARN" -Source $label -Detail "CATALOG.md に記載がない"
        }
    }
    foreach ($e in $harnessRelocated) {
        $hPath = Join-Path $libRoot ($e.Rel -replace "/", [IO.Path]::DirectorySeparatorChar)
        if (-not (Test-Path -LiteralPath $hPath)) {
            Add-Check -Id "harness-missing" -Severity "NG" -Target $e.Label -Detail "ファイルが存在しない"
            continue
        }
        if ($catalog -and ($catalog -notmatch [regex]::Escape($e.Label))) {
            Add-Check -Id "catalog-missing-entry" -Severity "WARN" -Source $e.Label -Detail "CATALOG.md に記載がない"
        }
    }

    if ($catalog) {
        foreach ($m in [regex]::Matches($catalog, '(?m)\|\s*(phases|skills)/([a-z0-9_-]+)\s*\|')) {
            $kind = $m.Groups[1].Value; $name = $m.Groups[2].Value
            $p = Join-Path $libRoot (Join-Path $kind $name)
            if (-not (Test-Path -LiteralPath $p)) {
                Add-Check -Id "catalog-stale-entry" -Severity "NG" -Source "CATALOG.md" -Target "$kind/$name" -Detail "CATALOG 記載があるが実体が無い"
            }
        }
        foreach ($m in [regex]::Matches($catalog, '(?m)\|\s*doc-templates/([\w.-]+\.(?:md|json))\s*\|')) {
            $name = $m.Groups[1].Value
            $p = Join-Path $tplDir $name
            if (-not (Test-Path -LiteralPath $p)) {
                Add-Check -Id "catalog-stale-entry" -Severity "NG" -Source "CATALOG.md" -Target "doc-templates/$name" -Detail "CATALOG 記載があるが実体が無い"
            }
        }
        foreach ($m in [regex]::Matches($catalog, '(?m)\|\s*rules/([\w.-]+\.md)\s*\|')) {
            $name = $m.Groups[1].Value
            $p = Join-Path $rulesDir $name
            if (-not (Test-Path -LiteralPath $p)) {
                Add-Check -Id "catalog-stale-entry" -Severity "NG" -Source "CATALOG.md" -Target "rules/$name" -Detail "CATALOG 記載があるが実体が無い"
            }
        }
        foreach ($m in [regex]::Matches($catalog, '(?m)\|\s*(harness/[\w./-]+\.psm?1)\s*\|')) {
            $rel = $m.Groups[1].Value -replace "^harness/", ""
            $p = Join-Path $libRoot (Join-Path "harness" ($rel -replace "/", [IO.Path]::DirectorySeparatorChar))
            if (-not (Test-Path -LiteralPath $p)) {
                Add-Check -Id "catalog-stale-entry" -Severity "NG" -Source "CATALOG.md" -Target ("harness/" + $rel) -Detail "CATALOG 記載があるが実体が無い"
            }
        }
    }

    if (Test-Path -LiteralPath $structurePath) {
        try {
            $structureObj = [System.IO.File]::ReadAllText($structurePath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
            foreach ($cat in @($structureObj.categories)) {
                $srcPath = $ProjectDir
                foreach ($seg in (($cat.src -replace "\\", "/") -split "/" | Where-Object { $_ })) {
                    $srcPath = Join-Path $srcPath $seg
                }
                if (-not (Test-Path -LiteralPath $srcPath)) {
                    Add-Check -Id "structure-src-missing" -Severity "NG" -Source $cat.id -Target $cat.src -Detail "structure.json の src が実在しない"
                }
                if ($catalog) {
                    $needle = $null
                    $dest = "$($cat.dest)"
                    if ($dest -match '^tools/agent/[^/\\]+\.ps1$') {
                        # CATALOG は harness/review/foo.ps1 のようにサブパス表記のため basename で照合
                        $needle = Split-Path -Leaf (($cat.src -replace '\\', '/'))
                    } elseif ($dest -eq "mcp-server") {
                        $needle = "mcp-server"
                    } elseif ($dest -eq "rules" -or $dest -eq ".agents/rules") {
                        $needle = "rules/"
                    } elseif ($dest -eq "docs/templates") {
                        $needle = "doc-templates/"
                    } elseif ($dest -eq "<skill-path>" -and $cat.id -match '^(phases|skills)$') {
                        $needle = "$($cat.id)/"
                    }
                    if ($needle -and ($catalog -notmatch [regex]::Escape($needle))) {
                        Add-Check -Id "structure-catalog-gap" -Severity "WARN" -Source $cat.id -Target $needle -Detail "structure エントリに対応する CATALOG 記載が見つからない"
                    }
                }
            }
        } catch {
            Add-Check -Id "structure-parse" -Severity "NG" -Detail "structure.json を読めない: $_"
        }
    }

    $readmeMust = @(
        @{ Path = "library/phases"; Needle = "phases/" },
        @{ Path = "library/skills"; Needle = "skills/" },
        @{ Path = "library/doc-templates"; Needle = "doc-templates/" },
        @{ Path = "library/rules"; Needle = "rules/" },
        @{ Path = "library/domain"; Needle = "domain/" },
        @{ Path = "library/harness"; Needle = "harness/" },
        @{ Path = "library/adapters"; Needle = "adapters/" },
        @{ Path = "library/mcp-server"; Needle = "mcp-server/" },
        @{ Path = "bootstrap"; Needle = "bootstrap/" },
        @{ Path = "import-knowledge"; Needle = "import-knowledge/" },
        @{ Path = "tools/agent"; Needle = "tools/agent" },
        @{ Path = "CATALOG.md"; Needle = "CATALOG.md" },
        @{ Path = "AGENTS.md"; Needle = "AGENTS.md" }
    )
    if (Test-Path -LiteralPath $readmePath) {
        $readme = Get-Content -LiteralPath $readmePath -Raw -Encoding UTF8
        foreach ($item in $readmeMust) {
            if ($readme -notmatch [regex]::Escape($item.Needle)) {
                Add-Check -Id "readme-tree-gap" -Severity "WARN" -Source "README.md" -Target $item.Path -Detail "README 構成に主要パスの記載が無い($($item.Needle))"
            }
            $fs = Join-Path $ProjectDir ($item.Path -replace "/", [IO.Path]::DirectorySeparatorChar)
            if (-not (Test-Path -LiteralPath $fs)) {
                Add-Check -Id "readme-stale-path" -Severity "WARN" -Source "README.md" -Target $item.Path -Detail "主要パスの実体が無い"
            }
        }
    } else {
        Add-Check -Id "readme-missing" -Severity "WARN" -Target "README.md" -Detail "README.md が無い"
    }
}

# --- 3. 残骸マーカー ---
if (-not $SkipMarkers) {
    $markerPattern = "TODO|未作成|WIP|【要編集】|見送り"
    $scanRoots = @()
    foreach ($d in @("library", "docs", "bootstrap")) {
        $p = Join-Path $ProjectDir $d
        if (Test-Path -LiteralPath $p) { $scanRoots += $p }
    }
    # 生成物・ローカル JSON は前回ヒットを再走査して info を増幅するため除外
    $outPathFull = [System.IO.Path]::GetFullPath($OutPath)
    $excludeMarkerNames = @(
        '.doc-freshness.json',
        '.doc-cleanup-candidates.json',
        '.verify-last.json',
        '.review-all.json'
    )
    $files = @()
    foreach ($rootScan in $scanRoots) {
        $files += @(Get-ChildItem -LiteralPath $rootScan -Recurse -Include *.md,*.ps1,*.psm1,*.json -File -ErrorAction SilentlyContinue |
            Where-Object {
                $full = [System.IO.Path]::GetFullPath($_.FullName)
                ($full -notmatch '[\\/](node_modules|\.git|dist|mcp-server)[\\/]') -and
                ($full -ine $outPathFull) -and
                ($excludeMarkerNames -notcontains $_.Name) -and
                -not ($_.Name -like '.*.json' -and $full -match '[\\/]docs[\\/]')
            })
    }
    foreach ($m in (Get-ChildItem -LiteralPath $ProjectDir -File -Filter *.md -ErrorAction SilentlyContinue)) { $files += $m }
    $hitLimit = 40
    $hitCount = 0
    foreach ($f in ($files | Sort-Object FullName -Unique)) {
        if ($hitCount -ge $hitLimit) {
            Add-Check -Id "stale-marker" -Severity "info" -Detail "マーカー候補が ${hitLimit} 件を超えたため打ち切り"
            break
        }
        $hits = Select-String -LiteralPath $f.FullName -Pattern $markerPattern -ErrorAction SilentlyContinue
        foreach ($h in @($hits)) {
            if ($hitCount -ge $hitLimit) { break }
            $rel = $f.FullName.Substring($ProjectDir.Length).TrimStart("\", "/")
            Add-Check -Id "stale-marker" -Severity "info" -Source $rel -Target ("L" + $h.LineNumber) -Detail ($h.Line.Trim())
            $hitCount++
        }
    }
}

# --- 出力 ---
$warnN = @($checks | Where-Object { $_.severity -eq "WARN" }).Count
$ngN = @($checks | Where-Object { $_.severity -eq "NG" }).Count
$infoN = @($checks | Where-Object { $_.severity -eq "info" }).Count
$okN = @($checks | Where-Object { $_.severity -eq "OK" }).Count
$payloadObj = [ordered]@{
    generatedAt = (Get-Date).ToString("o")
    summary     = [ordered]@{ ok = $okN; warn = $warnN; ng = $ngN; info = $infoN }
    checks      = @($checks | ForEach-Object {
        [ordered]@{
            id = $_.id; severity = $_.severity; source = $_.source; target = $_.target; detail = $_.detail
        }
    })
}
$parent = Split-Path -Parent $OutPath
if ($parent -and -not (Test-Path -LiteralPath $parent)) {
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
}
[System.IO.File]::WriteAllText($OutPath, ($payloadObj | ConvertTo-Json -Depth 6), [System.Text.UTF8Encoding]::new($false))
$summary = @{ ok = $okN; warn = $warnN; ng = $ngN; info = $infoN }

Write-Host ""
Write-Host "=== Doc Freshness Summary ===" -ForegroundColor Cyan
$display = @($checks | Where-Object { $_.severity -ne "info" } | Select-Object -First 40)
if ($display.Count -gt 0) {
    $display | Format-Table severity, id, source, target, detail -AutoSize -Wrap
}
Write-Host ("WARN: {0} / NG: {1} / info(markers): {2}" -f $summary.warn, $summary.ng, $summary.info)
Write-Host "JSON: $OutPath"
if ($summary.ng -gt 0) { exit 1 } else { exit 0 }