<#
.SYNOPSIS
  apply-distribution.ps1 - 対話で選択した配布差分を適用する
.DESCRIPTION
  init-project.ps1 -ListOnly の期待マップを使い、-Paths / -Categories で指定された
  ファイルだけをライブラリ clone からプロジェクトへコピーする
  (sync-library 再配布モードの「選択適用」を決定論的に実行する)。
  手順: 選択解決 → 確認 → バックアップ → コピー → マニフェスト更新 → context-audit。
  AGENTS.md は保護のため適用対象外 (差分マージは sync-library の対話手順で行う)。
  -AcknowledgeAgents 指定時は AGENTS.md 本体は上書きせずマニフェストハッシュのみ期待値へ同期する。
  stale(削除提案) は適用しない。PS5.1 準拠(??・三項演算子なし)。
  -Paths / -Categories はカンマ区切り (ネスト powershell -File 呼び出しで
  @() 配列が分割されるため CSV 形式)。
.EXIT
  0=適用成功 / 1=実行NG・検収NG / 2=設定不備・選択不備
.EXAMPLE
  powershell -File library/harness/apply-distribution.ps1 -Destination C:\proj -LibraryRoot C:\tmp\clone -Categories "harness-*" -DryRun
  powershell -File library/harness/apply-distribution.ps1 -Destination C:\proj -LibraryRoot C:\tmp\clone -Paths "tools/agent/verify.ps1,tools/agent/scan-secrets.ps1" -Force
  powershell -File library/harness/apply-distribution.ps1 -Destination C:\proj -LibraryRoot C:\tmp\clone -AcknowledgeAgents
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$Destination,
    [Parameter(Mandatory = $true)]
    [string]$LibraryRoot,
    [string]$Paths = "",
    [string]$Categories = "",
    [string]$Industry = "",
    [string[]]$Tools = @(),
    [string[]]$OptionalCategories = @(),
    [string[]]$SkillTargets = @(),
    [switch]$AcknowledgeAgents,
    [switch]$DryRun,
    [switch]$Force,
    [switch]$NoBackup,
    [switch]$NoVerify
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Exit-R([string]$Msg, [int]$Code) {
    Write-Host $Msg
    exit $Code
}

function Split-CsvList([string]$Csv) {
    return @("$Csv" -split '[;,]' | ForEach-Object { "$_".Trim() } | Where-Object { $_ })
}

function Normalize-DestPath([string]$P) { return (($P -replace '\\', '/').Trim()) }

function Expand-Packs {
    param([string[]]$CategoriesList)
    $reviewPack = @(
        "harness-review-common", "harness-review-tierdefinition", "harness-review-security",
        "harness-review-security-common", "harness-review-scansecrets-wrapper", "harness-review-security-checks",
        "harness-review-architecture", "harness-review-backend", "harness-review-contract", "harness-review-hotspots", "harness-review-all",
        "harness-content-build-api-inventory", "harness-route-scanner"
    )
    $dockerPack = @("docker-harness", "docker-root-dockerignore")
    $res = @()
    foreach ($c in $CategoriesList) {
        if ($c -eq "harness-review") {
            foreach ($rp in $reviewPack) { if ($res -notcontains $rp) { $res += $rp } }
        } elseif ($c -eq "harness-docker") {
            foreach ($dp in $dockerPack) { if ($res -notcontains $dp) { $res += $dp } }
        } else {
            if ($res -notcontains $c) { $res += $c }
        }
    }
    return $res
}

function Protect-JsonArrayProperties {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Json,
        [Parameter(Mandatory = $true)]
        [string[]]$PropNames
    )
    $result = $Json
    foreach ($prop in $PropNames) {
        $escaped = [regex]::Escape($prop)
        $pattern = '(?m)^(\s*)"' + $escaped + '"\s*:\s*"((?:\\.|[^"\\])*)"(,)?\s*$'
        $evaluator = [System.Text.RegularExpressions.MatchEvaluator]{
            param($m)
            $indent = $m.Groups[1].Value
            $val = $m.Groups[2].Value
            $comma = $m.Groups[3].Value
            return "$indent`"$prop`": [`r`n$indent  `"$val`"`r`n$indent]$comma"
        }
        $result = [regex]::Replace($result, $pattern, $evaluator)
    }
    return $result
}

function Get-OptionalCategoriesFromPaths {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$PathList,
        [Parameter(Mandatory = $true)]
        [object[]]$CategoriesList,
        [string[]]$Targets = @()
    )
    $matched = @()
    $skillRoots = @()
    foreach ($st in $Targets) {
        $normSt = ($st -replace '\\', '/').Trim().TrimEnd('/')
        if ($normSt -and $skillRoots -notcontains $normSt) { $skillRoots += $normSt }
    }
    foreach ($defRoot in @('.opencode/skill', '.claude/skills', '.cursor/skills', '.codex/skills')) {
        if ($skillRoots -notcontains $defRoot) { $skillRoots += $defRoot }
    }

    $optCats = @($CategoriesList | Where-Object { "$($_.distribute)" -eq "optional" })

    foreach ($rawP in $PathList) {
        $p = ($rawP -replace '\\', '/').Trim()
        if (-not $p) { continue }

        foreach ($cat in $optCats) {
            $catId = "$($cat.id)"
            $dest = ("$($cat.dest)" -replace '\\', '/').Trim().TrimEnd('/')
            $mode = "$($cat.mode)"
            $hasMembers = ($cat.PSObject.Properties.Name -contains 'members') -and ($cat.members)

            $hit = $false

            if ($dest -eq "<skill-path>") {
                if ($hasMembers) {
                    foreach ($m in @($cat.members)) {
                        foreach ($root in $skillRoots) {
                            $targetPrefix = "$root/$m"
                            if ($p -eq $targetPrefix -or $p.StartsWith("$targetPrefix/")) {
                                $hit = $true
                                break
                            }
                        }
                        if ($hit) { break }
                    }
                }
            } elseif ($catId -like "rules-*" -and $hasMembers) {
                foreach ($m in @($cat.members)) {
                    if ($p -eq "$dest/$m" -or $p -eq "$dest/$m.md" -or $p.StartsWith("$dest/$m/")) {
                        $hit = $true
                        break
                    }
                }
            } elseif ($hasMembers) {
                foreach ($m in @($cat.members)) {
                    $leaf = Split-Path -Leaf $p
                    if ($p -eq "$dest/$m" -or $p -eq "$dest/$m.md" -or $p -eq "$dest/$m.json" -or $p.StartsWith("$dest/$m/") -or (($p -eq "$dest/$leaf" -or $p.StartsWith("$dest/")) -and ($leaf -eq "$m" -or $leaf -eq "$m.md" -or $leaf -eq "$m.json"))) {
                        $hit = $true
                        break
                    }
                }
            } elseif ($mode -eq "dir") {
                if ($p -eq $dest -or $p.StartsWith("$dest/")) {
                    $hit = $true
                }
            } elseif ($mode -eq "file") {
                if ($p -eq $dest) {
                    $hit = $true
                }
            }

            if ($hit -and $matched -notcontains $catId) {
                $matched += $catId
            }
        }
    }
    return $matched
}

if (-not (Test-Path -LiteralPath $Destination)) { Exit-R ("[NG] Destination が無い: " + $Destination) 2 }
$destAbs = (Resolve-Path -LiteralPath $Destination).Path
if (-not (Test-Path -LiteralPath $LibraryRoot)) { Exit-R ("[NG] LibraryRoot が無い: " + $LibraryRoot) 2 }
$libAbs = (Resolve-Path -LiteralPath $LibraryRoot).Path

# --- 共通モジュール読み込み ---
$commonCandidates = @(
    (Join-Path $libAbs "library\harness\lib\Common.psm1"),
    (Join-Path $PSScriptRoot "lib\Common.psm1"),
    (Join-Path $PSScriptRoot "..\..\library\harness\lib\Common.psm1"),
    (Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) "library\harness\lib\Common.psm1")
)
foreach ($c in $commonCandidates) {
    if ($c -and (Test-Path -LiteralPath $c)) {
        Import-Module (Resolve-Path -LiteralPath $c).Path -Force
        break
    }
}
$script:PwshExe = if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { Get-PwshExecutable } else { if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" } }
$initScript = Join-Path $libAbs (Join-Path "tools" (Join-Path "agent" "init-project.ps1"))
if (-not (Test-Path -LiteralPath $initScript)) { Exit-R ("[NG] init-project.ps1 が無い: " + $libAbs) 2 }
if (-not $Paths.Trim() -and -not $Categories.Trim() -and -not $AcknowledgeAgents) {
    Exit-R "[NG] -Paths か -Categories のいずれかを指定すること" 2
}

# --- structure.json 読み込み ---
$structureFile = Join-Path $libAbs (Join-Path "library" "structure.json")
if (-not (Test-Path -LiteralPath $structureFile)) { Exit-R ("[NG] structure.json が無い: " + $structureFile) 2 }
try {
    $structureManifest = [IO.File]::ReadAllText($structureFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
} catch {
    Exit-R ("[NG] structure.json を読めない: " + $_) 2
}

# --- 前回マニフェスト + 条件引継ぎ (compare-distribution と同一規則) ---
$manifestFile = Join-Path $destAbs (Join-Path "docs" (Join-Path "templates" ".library-manifest.json"))
if (-not (Test-Path -LiteralPath $manifestFile)) {
    Exit-R "[NG] 配布マニフェストが無い。v5 以降の init-project.ps1 を一度実行すること" 2
}
try {
    $prev = [IO.File]::ReadAllText($manifestFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
} catch {
    Exit-R ("[NG] マニフェストを読めない: " + $_) 2
}
if (-not $Industry -and "$($prev.industry)") { $Industry = "$($prev.industry)" }
$Tools = @(Split-CsvList ($Tools -join ','))
if (@($Tools).Count -eq 0 -and @($prev.tools).Count -gt 0) { $Tools = @(Split-CsvList ($prev.tools -join ',')) }

# 1. 既存状態 (prev.optionalCategories ∪ prev.files の optional ∪ mcp-server) + -OptionalCategories 明示
$baseOptional = @()
if ($prev -and $prev.optionalCategories) {
    foreach ($piece in @(Split-CsvList ($prev.optionalCategories -join ','))) {
        if ($piece -and $baseOptional -notcontains $piece) { $baseOptional += $piece }
    }
}
$optCatSet = @{}
foreach ($c in @($structureManifest.categories)) {
    if ("$($c.distribute)" -eq "optional") { $optCatSet["$($c.id)"] = $true }
}
if ($prev -and $prev.files) {
    foreach ($f in @($prev.files)) {
        $catId = "$($f.category)".Trim()
        $path = "$($f.path)".Trim()
        if ($catId -and $optCatSet.ContainsKey($catId)) {
            if ($baseOptional -notcontains $catId) { $baseOptional += $catId }
        } elseif ($path -like "mcp-server/*" -or $path -eq "mcp-server") {
            if ($baseOptional -notcontains "mcp-server") { $baseOptional += "mcp-server" }
        }
    }
}
foreach ($piece in @(Split-CsvList ($OptionalCategories -join ','))) {
    if ($piece -and $baseOptional -notcontains $piece) { $baseOptional += $piece }
}

# スキル配置先の復元
$SkillTargets = @(Split-CsvList ($SkillTargets -join ','))
if ($SkillTargets.Count -eq 0) {
    $knownRoots = @(".opencode/skill", ".claude/skills", ".cursor/skills", ".codex/skills")
    $SkillTargets = @($knownRoots | Where-Object { $r = $_; @($prev.files | Where-Object { $_.path.StartsWith("$r/") }).Count -gt 0 } | ForEach-Object { $_ -replace '/', '\' })
}

# 2. メモリ上での -ListOnly 前処理: -Categories / -Paths からの optional 自動逆引き加算
$wantPaths = @(Split-CsvList $Paths | ForEach-Object { Normalize-DestPath $_ })
$wantCats = @(Expand-Packs (Split-CsvList $Categories))

$listOnlyOpt = @($baseOptional)
# -Categories (-like マッチ) による optional カテゴリ逆引き
foreach ($wc in $wantCats) {
    foreach ($cat in @($structureManifest.categories)) {
        if ("$($cat.distribute)" -eq "optional" -and "$($cat.id)" -like $wc) {
            $cid = "$($cat.id)"
            if ($listOnlyOpt -notcontains $cid) { $listOnlyOpt += $cid }
        }
    }
}
# -Paths による optional カテゴリ逆引き
if ($wantPaths.Count -gt 0) {
    $fromPaths = Get-OptionalCategoriesFromPaths -PathList $wantPaths -CategoriesList @($structureManifest.categories) -Targets $SkillTargets
    foreach ($cid in $fromPaths) {
        if ($listOnlyOpt -notcontains $cid) { $listOnlyOpt += $cid }
    }
}
$resolvedListOnlyOpt = @(Expand-Packs $listOnlyOpt)

# --- 期待マップ取得 ---
$dummyDest = Join-Path ([IO.Path]::GetTempPath()) ("__agsetup_apply_" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$listOutFile = Join-Path ([IO.Path]::GetTempPath()) ("__agsetup_applyout_" + [guid]::NewGuid().ToString("N").Substring(0, 8) + ".json")
$listArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", $initScript, "-Destination", $dummyDest, "-ListOnly", "-ListOutFile", $listOutFile)
if ($Industry) { $listArgs += @("-Industry", $Industry) }
if (@($Tools).Count -gt 0) { $listArgs += @("-Tools", (@($Tools) -join ',')) }
if (@($resolvedListOnlyOpt).Count -gt 0) { $listArgs += @("-OptionalCategories", (@($resolvedListOnlyOpt) -join ',')) }
if (@($SkillTargets).Count -gt 0) { $listArgs += @("-SkillTargets", (@($SkillTargets) -join ';')) }
& $script:PwshExe @listArgs *> $null
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $listOutFile)) {
    Exit-R "[NG] init-project -ListOnly が失敗" 1
}
try {
    $expected = [IO.File]::ReadAllText($listOutFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
} catch {
    Exit-R "[NG] ListOnly 出力を解析できない" 1
} finally {
    Remove-Item -LiteralPath $listOutFile -Force -ErrorAction SilentlyContinue
}

# --- 選択解決 ---
$selected = @()
$unknown = @()
foreach ($p in $wantPaths) {
    $hit = @($expected.files | Where-Object { (Normalize-DestPath "$($_.path)") -eq $p })
    if ($hit.Count -eq 0) { $unknown += $p } else { $selected += $hit }
}
foreach ($c in $wantCats) {
    $hit = @($expected.files | Where-Object { "$($_.category)" -like $c })
    if ($hit.Count -eq 0) { $unknown += ("category:" + $c) } else { $selected += $hit }
}
$seen = @{}
$selected = @($selected | Where-Object { $k = (Normalize-DestPath "$($_.path)"); if ($seen.ContainsKey($k)) { $false } else { $seen[$k] = $true; $true } })
if ($unknown.Count -gt 0) { Exit-R ("[NG] 期待集合に無い選択: " + ($unknown -join ', ')) 2 }

# AGENTS.md は保護 (init-project の Copy-Safe と同一規則)
$agentsHits = @($selected | Where-Object { (Normalize-DestPath "$($_.path)") -eq 'AGENTS.md' })
if ($agentsHits.Count -gt 0) {
    Write-Host "[WARN] AGENTS.md は保護のため適用対象外 (差分マージは sync-library の対話手順で行うこと)" -ForegroundColor Yellow
    $agKeys = @($agentsHits | ForEach-Object { Normalize-DestPath "$($_.path)" })
    $selected = @($selected | Where-Object { $agKeys -notcontains (Normalize-DestPath "$($_.path)") })
}
if ($selected.Count -eq 0 -and -not $AcknowledgeAgents) { Exit-R "[NG] 適用対象が0件 (保護除外後)" 2 }

Write-Host ("適用対象: {0} 件 (library v{1} -> {2})" -f $selected.Count, $expected.structureVersion, $destAbs)
foreach ($s in ($selected | Select-Object -First 40)) {
    $ex = "new"
    if ($s.PSObject -and ($s.PSObject.Properties.Name -contains 'src') -and "$($s.src)") { $ex = "$($s.src)" }
    Write-Host ("  {0} [{1}] <= {2}" -f $s.path, $s.category, $ex)
}
if ($selected.Count -gt 40) { Write-Host ("  ... 他 {0} 件" -f ($selected.Count - 40)) }
if ($AcknowledgeAgents) {
    Write-Host "  [ACK] AGENTS.md マニフェストハッシュ同期 (ファイル本体は上書きしません)"
}

if ($DryRun) { Write-Host "[DRYRUN] 適用しない"; exit 0 }
if (-not $Force -and $selected.Count -gt 0) {
    $ans = Read-Host ("適用しますか ({0} 件) [y/N]" -f $selected.Count)
    if ($ans -ne 'y' -and $ans -ne 'Y') { Write-Output "中止した"; exit 0 }
}

# --- バックアップ ---
$backupDir = ""
if (-not $NoBackup -and $selected.Count -gt 0) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $backupDir = Join-Path $destAbs (Join-Path "docs" (Join-Path "templates" (".library-backup-" + $stamp)))
    foreach ($s in $selected) {
        $cur = Join-Path $destAbs ((Normalize-DestPath "$($s.path)") -replace '/', '\')
        if (Test-Path -LiteralPath $cur -PathType Leaf) {
            $dst = Join-Path $backupDir ((Normalize-DestPath "$($s.path)") -replace '/', '\')
            $dd = Split-Path -Parent $dst
            if (-not (Test-Path -LiteralPath $dd)) { New-Item -ItemType Directory -Path $dd -Force | Out-Null }
            Copy-Item -LiteralPath $cur -Destination $dst -Force
        }
    }
    if (Test-Path -LiteralPath $backupDir) { Write-Host ("[info] バックアップ: {0}" -f $backupDir) }
}

# --- コピー ---
$applied = 0
foreach ($s in $selected) {
    if (-not ($s.PSObject -and ($s.PSObject.Properties.Name -contains 'src')) -or -not "$($s.src)") {
        Exit-R ("[NG] src 不明のため中断: " + $s.path + " (init-project.ps1 が古い可能性)") 1
    }
    $srcFull = Join-Path $libAbs ((Normalize-DestPath "$($s.src)") -replace '/', '\')
    if (-not (Test-Path -LiteralPath $srcFull -PathType Leaf)) {
        Exit-R ("[NG] 複製元が無いため中断: " + $s.src) 1
    }
    $dstFull = Join-Path $destAbs ((Normalize-DestPath "$($s.path)") -replace '/', '\')
    $dd = Split-Path -Parent $dstFull
    if (-not (Test-Path -LiteralPath $dd)) { New-Item -ItemType Directory -Path $dd -Force | Out-Null }
    Copy-Item -LiteralPath $srcFull -Destination $dstFull -Force
    $applied++
}
Write-Host ("[OK] コピー: {0} 件" -f $applied)

# --- マニフェスト更新 ---
$auditVersion = 0
try {
    $filesList = @($prev.files)
    $byPath = @{}
    for ($i = 0; $i -lt $filesList.Count; $i++) { $byPath[(Normalize-DestPath "$($filesList[$i].path)")] = $i }
    foreach ($s in $selected) {
        $k = Normalize-DestPath "$($s.path)"
        $entry = [pscustomobject]@{ path = "$($s.path)"; sha256 = "$($s.sha256)"; category = "$($s.category)" }
        if ($s.PSObject -and ($s.PSObject.Properties.Name -contains 'src') -and "$($s.src)") {
            $entry | Add-Member -NotePropertyName 'src' -NotePropertyValue "$($s.src)"
        }
        if ($byPath.ContainsKey($k)) { $filesList[$byPath[$k]] = $entry } else { $filesList += $entry }
    }

    if ($AcknowledgeAgents) {
        $expAgents = @($expected.files | Where-Object { (Normalize-DestPath "$($_.path)") -eq 'AGENTS.md' })
        if ($expAgents.Count -gt 0) {
            $ea = $expAgents[0]
            $entry = [pscustomobject]@{ path = "$($ea.path)"; sha256 = "$($ea.sha256)"; category = "$($ea.category)" }
            if ($ea.PSObject -and ($ea.PSObject.Properties.Name -contains 'src') -and "$($ea.src)") {
                $entry | Add-Member -NotePropertyName 'src' -NotePropertyValue "$($ea.src)"
            }
            $foundIdx = -1
            for ($i = 0; $i -lt $filesList.Count; $i++) {
                if ((Normalize-DestPath "$($filesList[$i].path)") -eq 'AGENTS.md') { $foundIdx = $i; break }
            }
            if ($foundIdx -ge 0) {
                $filesList[$foundIdx] = $entry
            } else {
                $filesList += $entry
            }
            Write-Host "[OK] AGENTS.md マニフェストハッシュ同期"
        }
    }

    # $finalOptional 算出
    $finalOptList = @()
    foreach ($f in $filesList) {
        $catId = "$($f.category)".Trim()
        $path = "$($f.path)".Trim()
        if ($catId -and $optCatSet.ContainsKey($catId)) {
            if ($finalOptList -notcontains $catId) { $finalOptList += $catId }
        }
        if ($path -like "mcp-server/*" -or $path -eq "mcp-server") {
            if ($finalOptList -notcontains "mcp-server") { $finalOptList += "mcp-server" }
        }
    }
    foreach ($o in $resolvedListOnlyOpt) {
        if ($o -and $finalOptList -notcontains $o) { $finalOptList += $o }
    }
    [string[]]$finalOptional = @($finalOptList)

    $prev.files = $filesList
    $prev | Add-Member -NotePropertyName 'optionalCategories' -NotePropertyValue $finalOptional -Force
    $prev | Add-Member -NotePropertyName 'industry' -NotePropertyValue "$Industry" -Force
    $prev | Add-Member -NotePropertyName 'tools' -NotePropertyValue ([string[]]@($Tools)) -Force

    # remainingDiffCount 算出 ($expected.files の AGENTS.md 以外の未適用件数)
    $afterByPath = @{}
    foreach ($f in $filesList) {
        $afterByPath[(Normalize-DestPath "$($f.path)")] = "$($f.sha256)"
    }
    $remainingDiffCount = 0
    foreach ($ef in @($expected.files)) {
        $np = Normalize-DestPath "$($ef.path)"
        if ($np -eq 'AGENTS.md') { continue }
        if (-not $afterByPath.ContainsKey($np) -or ($afterByPath[$np] -ne "$($ef.sha256)")) {
            $remainingDiffCount++
        }
    }

    $installedStamp = (Get-Date -Format "yyyy-MM-dd HH:mm")
    $prev.installedAt = $installedStamp

    if ($remainingDiffCount -gt 0) {
        $keptVersion = 0
        if ($prev.PSObject.Properties.Name -contains 'structureVersion' -and "$($prev.structureVersion)" -match '^\d+$') {
            $keptVersion = [int]$prev.structureVersion
        }
        $prev.structureVersion = $keptVersion
        $prev | Add-Member -NotePropertyName 'partialVersion' -NotePropertyValue ([int]$expected.structureVersion) -Force
        $prev | Add-Member -NotePropertyName 'remainingDiffCount' -NotePropertyValue $remainingDiffCount -Force

        Write-Host ("[WARN] 部分適用のため structureVersion は v{0} を維持しました (v{1} の未適用差分が {2} 件残っています)" -f $keptVersion, $expected.structureVersion, $remainingDiffCount) -ForegroundColor Yellow

        $versionObj = [ordered]@{
            structureVersion   = $keptVersion
            partialVersion     = [int]$expected.structureVersion
            remainingDiffCount = $remainingDiffCount
            installedAt        = $installedStamp
        }
        $auditVersion = $keptVersion
    } else {
        $prev.structureVersion = [int]$expected.structureVersion
        if ($prev.PSObject.Properties.Name -contains 'partialVersion') {
            $prev.PSObject.Properties.Remove('partialVersion')
        }
        if ($prev.PSObject.Properties.Name -contains 'remainingDiffCount') {
            $prev.PSObject.Properties.Remove('remainingDiffCount')
        }

        $versionObj = [ordered]@{
            structureVersion = [int]$expected.structureVersion
            installedAt      = $installedStamp
        }
        $auditVersion = [int]$expected.structureVersion
    }

    $manifestJson = $prev | ConvertTo-Json -Depth 4
    $manifestJson = Protect-JsonArrayProperties -Json $manifestJson -PropNames @("optionalCategories", "tools", "skillTargets")
    [System.IO.File]::WriteAllText($manifestFile, $manifestJson, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host ("[OK] マニフェスト更新 (structure v{0})" -f $prev.structureVersion)

    $versionFile = Join-Path $destAbs (Join-Path "docs" (Join-Path "templates" ".library-version"))
    $versionJson = $versionObj | ConvertTo-Json
    [System.IO.File]::WriteAllText($versionFile, $versionJson, (New-Object System.Text.UTF8Encoding($false)))

    $agentConfigFile = Join-Path $destAbs (Join-Path ".agent-setup" "config.json")
    if (Test-Path -LiteralPath $agentConfigFile) {
        try {
            $cfgText = [IO.File]::ReadAllText($agentConfigFile, [Text.Encoding]::UTF8)
            $cfg = $cfgText | ConvertFrom-Json
            if ($cfg -and $cfg.PSObject.Properties.Name -contains 'distribution' -and $cfg.distribution) {
                $cfg.distribution | Add-Member -NotePropertyName 'optionalCategories' -NotePropertyValue $finalOptional -Force
                $cfgJson = $cfg | ConvertTo-Json -Depth 5
                $cfgJson = Protect-JsonArrayProperties -Json $cfgJson -PropNames @("optionalCategories", "tools", "skillTargets")
                [System.IO.File]::WriteAllText($agentConfigFile, $cfgJson, (New-Object System.Text.UTF8Encoding($false)))
                Write-Host "[OK] .agent-setup\config.json の distribution.optionalCategories を同期"
            }
        } catch {
            Write-Host ("[WARN] .agent-setup\config.json の同期に失敗しました: " + $_) -ForegroundColor Yellow
        }
    }
} catch {
    Exit-R ("[NG] マニフェスト更新失敗: " + $_ + " (コピー済み。バックアップ: " + $backupDir + ")") 1
}

# --- 検収 ---
if (-not $NoVerify) {
    $audit = Join-Path $libAbs (Join-Path "library" (Join-Path "harness" "context-audit.ps1"))
    if (Test-Path -LiteralPath $audit) {
        $auditArgs = @("-NoProfile", "-File", $audit, "-ProjectDir", $destAbs)
        if ($auditVersion -gt 0) {
            $auditArgs += @("-LibraryVersion", "$auditVersion")
        } else {
            $auditArgs += @("-LibraryVersion", "0")
        }
        & $script:PwshExe @auditArgs | Out-String | Write-Output
        if ($LASTEXITCODE -ne 0) {
            Exit-R ("[NG] 検収NG (適用は完了)。context-audit の指摘を解消すること。バックアップ: " + $backupDir) 1
        }
        Write-Host "[OK] 検収: context-audit 通過"
    } else {
        Write-Host "[WARN] context-audit.ps1 が無いため検収を省略" -ForegroundColor Yellow
    }
}
Write-Host ("[OK] 適用完了: {0} 件" -f $applied)
exit 0
