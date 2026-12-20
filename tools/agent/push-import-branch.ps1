<#
.SYNOPSIS
  push-import-branch.ps1 - 還流バッチをブランチ push する
.DESCRIPTION
  2モード:
  - library (簡易還流の標準. -Target library): -BatchDir の報告
    (bugfix-report-template.md 準拠) から manifest.md を生成・検証し、
    ライブラリを一時 clone → import-knowledge/<slug>/ に配置 →
    reflux-* ブランチでライブラリ remote へ push する。成功時は clone を
    削除する (後片付け. -KeepClone で残す)。main/master への push は拒否する。
    起動時に Temp 配下の reflux-* 残骸を一覧表示する（一覧のみ。-SweepTemp で一括削除）。
  - project (従来. -Target project): .agent-setup/config.json の projectRepo を読み、
    import-knowledge バッチを import-knowledge-<番号> ブランチで push する。
  認証は http.extraHeader 方式 (リモートURLにトークンを残さない)。
  既定で実行前確認を求める。
  PS5.1 準拠(??・三項演算子なし)。spec docs/spec/dual-repo-config.md §3/§4。
.EXIT
  0=成功 / 1=検証・実行NG / 2=設定不備
.EXAMPLE
  powershell -File tools/agent/push-import-branch.ps1 -Target library -BatchDir .\reflux-001 -Type bugfix -Scope tools -Force
  powershell -File tools/agent/push-import-branch.ps1 -Target library -BatchDir .\reflux-001 -DryRun
  powershell -File tools/agent/push-import-branch.ps1 -Destination C:\proj -IssueNumber 42 -Force
  powershell -File tools/agent/push-import-branch.ps1 -Destination C:\proj -DryRun
#>
param(
    [string]$Destination = "",
    [string]$Target = "project",
    [string]$BatchDir = "",
    [string]$ReportFile = "report.md",
    [string]$Slug = "",
    [string]$Type = "bugfix",
    [string]$Scope = "tools",
    [string]$Breaking = "no",
    [string]$BranchName = "",
    [string]$LibraryRepo = "",
    [string]$LibraryRoot = "",
    [string]$WorkDir = "",
    [string]$LibraryTokenEnv = "",
    [string]$ProjectName = "",
    [string]$ConfigPath = "",
    [string]$IssueNumber = "",
    [string]$Summary = "",
    [string]$Category = "",
    [string]$SourceLabel = "",
    [string]$Reason = "",
    [string]$BodyFile = "",
    [switch]$KeepClone,
    [switch]$SweepTemp,
    [switch]$NoVerify,
    [switch]$DryRun,
    [switch]$Force
)
$ErrorActionPreference = 'Continue'
# NOTE: 'Continue' + explicit $LASTEXITCODE checks (not 'Stop') — git writes
# progress to stderr, which becomes ErrorRecords and would otherwise throw
# before $LASTEXITCODE is read (same pattern as run-in-container.ps1).
$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
$libRoot = Split-Path -Parent (Split-Path -Parent $here)

# --- 共通モジュール読み込み ---
$commonCandidates = @(
    (Join-Path $here "lib\Common.psm1"),
    (Join-Path $here "..\..\library\harness\lib\Common.psm1"),
    (Join-Path $libRoot "library\harness\lib\Common.psm1")
)
foreach ($c in $commonCandidates) {
    if ($c -and (Test-Path -LiteralPath $c)) {
        Import-Module (Resolve-Path -LiteralPath $c).Path -Force
        break
    }
}
$script:PwshExe = if (Get-Command Get-PwshExecutable -ErrorAction SilentlyContinue) { Get-PwshExecutable } else { if (Get-Command pwsh -ErrorAction SilentlyContinue) { "pwsh" } else { "powershell" } }

function Exit-NG([string]$Msg, [int]$Code) {
    Write-Host ("[NG] {0}" -f $Msg) -ForegroundColor Red
    exit $Code
}
function Get-ReportField([string]$Text, [string]$Key) {
    $m = [regex]::Match($Text, "(?m)^-\s*$([regex]::Escape($Key))\s*:\s*(.+)$")
    if ($m.Success) { return $m.Groups[1].Value.Trim() } else { return "" }
}
function Test-PlaceholderValue([string]$Val) {
    if (-not $Val -or -not $Val.Trim()) { return $true }
    $t = $Val.Trim()
    if ($t -match '^\s*<[^>]+>\s*$') { return $true }
    if ($t -match '<[^>]*>') { return $true }
    if ($t -match '(?i)^\s*(例[:：]|TODO|TBD|XXX|N/A)\b') { return $true }
    return $false
}
function Sanitize-Slug([string]$Raw) {
    $s = $Raw.ToLowerInvariant() -replace '[^a-z0-9]+', '-'
    $s = $s.Trim('-')
    if ($s.Length -gt 60) { $s = $s.Substring(0, 60).Trim('-') }
    return $s
}

if ($Target -ne 'project' -and $Target -ne 'library') { Exit-NG "Target は project|library: $Target" 1 }

# --- ハーネス解決 (同梱優先・ライブラリ正本フォールバック) ---
$harnessDir = $here
$batchCheck = Join-Path $harnessDir 'check-import-batch.ps1'
if (-not (Test-Path -LiteralPath $batchCheck)) {
    $alt = Join-Path $libRoot (Join-Path 'library' (Join-Path 'harness' 'check-import-batch.ps1'))
    if (Test-Path -LiteralPath $alt) { $harnessDir = Split-Path -Parent $alt; $batchCheck = $alt }
}
$gateKeysPath = Join-Path $harnessDir 'gate-keys.json'

# --- 設定リーダ解決 ---
$reader = ""
foreach ($cand in @((Join-Path $harnessDir "read-agent-setup-config.ps1"), (Join-Path $here "read-agent-setup-config.ps1"))) {
    if (Test-Path -LiteralPath $cand) { $reader = $cand; break }
}

# ================= library モード (簡易還流) =================
if ($Target -eq 'library') {
    if (-not $BatchDir) { Exit-NG "library モードは -BatchDir が必須" 1 }
    if (-not (Test-Path -LiteralPath $BatchDir)) { Exit-NG "BatchDir が無い: $BatchDir" 1 }
    $batchAbs = (Resolve-Path -LiteralPath $BatchDir).Path

    $Type = $Type.Trim().ToLowerInvariant()
    if ($Type -notmatch '^(reflux|enhancement|bugfix)$') { Exit-NG "Type は reflux|enhancement|bugfix: $Type" 1 }
    $Scope = $Scope.Trim().ToLowerInvariant()
    if ($Scope -notmatch '^(rules|skills|tools|structure|docs)$') { Exit-NG "Scope は rules|skills|tools|structure|docs: $Scope" 1 }
    $Breaking = $Breaking.Trim().ToLowerInvariant()
    if ($Breaking -notmatch '^(yes|no)$') { Exit-NG "Breaking は yes|no: $Breaking" 1 }

    $slug = $Slug
    if (-not $slug) { $slug = Split-Path -Leaf $batchAbs }
    $slug = Sanitize-Slug $slug
    if (-not $slug) { Exit-NG "slug を決定できない (-Slug で指定)" 1 }

    $branch = $BranchName
    if (-not $branch) { $branch = "reflux-$Type-$slug" }
    # main 保護: 直接 push 禁止 (GitHub 側ブランチ保護との二重化)
    if ($branch -match '^(main|master)$') { Exit-NG "main/master への直接 push は禁止 (branch=$branch)" 1 }
    if ($branch -notmatch '^[A-Za-z0-9][A-Za-z0-9/._-]*$') { Exit-NG "branch 名が不正: $branch" 1 }

    $reportPath = Join-Path $batchAbs $ReportFile
    if (-not (Test-Path -LiteralPath $reportPath -PathType Leaf)) { Exit-NG "報告ファイルが無い: $reportPath" 1 }
    $reportText = [IO.File]::ReadAllText($reportPath, [Text.Encoding]::UTF8)

    # --- manifest 生成 (既存があれば使用) ---
    $manifestPath = Join-Path $batchAbs 'manifest.md'
    if (Test-Path -LiteralPath $manifestPath) {
        Write-Output "[info] manifest.md は既存を使用: $manifestPath"
    } else {
        $proj = Get-ReportField $reportText 'project'
        if ($ProjectName) { $proj = $ProjectName }
        $repDate = Get-ReportField $reportText 'date'
        if (-not $repDate -or (Test-PlaceholderValue $repDate)) { $repDate = Get-Date -Format "yyyy-MM-dd" }
        $sumVal = $Summary
        if (-not $sumVal) { $sumVal = Get-ReportField $reportText '要約' }
        $catVal = $Category
        if (-not $catVal) { $catVal = Get-ReportField $reportText '推奨カテゴリ' }
        $srcVal = $SourceLabel
        if (-not $srcVal) { $srcVal = Get-ReportField $reportText '出典' }
        $reasonVal = $Reason
        if (-not $reasonVal) { $reasonVal = Get-ReportField $reportText '案件固有ではない根拠' }
        $bodyVal = $BodyFile
        if (-not $bodyVal) { $bodyVal = Get-ReportField $reportText '本文ファイル' }
        if (-not $bodyVal) { $bodyVal = Split-Path -Leaf $reportPath }

        $gateKeys = @('再利用性', '環境非依存性', '新規性', '無害化')
        if (Test-Path -LiteralPath $gateKeysPath) {
            try { $gateKeys = (Get-Content $gateKeysPath -Raw -Encoding UTF8 | ConvertFrom-Json).gateKeys } catch { }
        }
        $gateLines = @()
        $missing = @()
        if (Test-PlaceholderValue $proj) { $missing += 'project' }
        if (Test-PlaceholderValue $sumVal) { $missing += '要約' }
        if (Test-PlaceholderValue $catVal) { $missing += '推奨カテゴリ' }
        if (Test-PlaceholderValue $srcVal) { $missing += '出典' }
        if (Test-PlaceholderValue $reasonVal) { $missing += '案件固有ではない根拠' }
        foreach ($gk in $gateKeys) {
            $gv = Get-ReportField $reportText $gk
            if (-not $gv -or $gv -notmatch '^はい' -or (Test-PlaceholderValue $gv)) { $missing += ("ゲート:" + $gk); continue }
            $gateLines += ("- " + $gk + ": " + $gv)
        }
        $bodyFull = Join-Path $batchAbs ($bodyVal -replace '/', [IO.Path]::DirectorySeparatorChar)
        if (Test-PlaceholderValue $bodyVal) { $missing += ("本文ファイル:" + $bodyVal) }
        elseif (-not (Test-Path -LiteralPath $bodyFull -PathType Leaf)) { $missing += ("本文ファイル実在:" + $bodyVal) }
        if ($missing.Count -gt 0) {
            Exit-NG ("報告の未記入欄: " + ($missing -join ', ') + "。report を埋めて再実行") 1
        }
        $mlines = @(
            "- project: $proj",
            "- date: $repDate",
            "- type: $Type",
            "- scope: $Scope",
            "- breaking: $Breaking",
            "- source_repo: $srcVal",
            "",
            "---",
            "",
            "## Candidate: $slug",
            "",
            "- 出典: $srcVal",
            "- 要約: $sumVal",
            "- 推奨カテゴリ: $catVal",
            "- 本文パス: $bodyVal",
            "- 案件固有ではない根拠: $reasonVal",
            "",
            "### 還流ゲート（すべて「はい」＋根拠）",
            ""
        )
        $mlines += $gateLines
        [IO.File]::WriteAllText($manifestPath, (($mlines -join "`r`n") + "`r`n"), (New-Object Text.UTF8Encoding($false)))
        Write-Output ("[info] manifest.md を生成: $manifestPath")
    }

    # --- 品質ゲート ---
    if (-not $NoVerify) {
        if (-not (Test-Path -LiteralPath $batchCheck)) { Exit-NG "check-import-batch.ps1 が無い" 1 }
        & $script:PwshExe -NoProfile -File $batchCheck -BatchDir $batchAbs | Out-String | Write-Output
        if ($LASTEXITCODE -ne 0) { Exit-NG "check-import-batch NG のため中止" 1 }
    }

    # --- ライブラリ repo 解決 ---
    $repoUrl = $LibraryRepo
    $cfg = $null
    $cfgPath = $ConfigPath
    if (-not $cfgPath) { $cfgPath = Join-Path (Get-Location).Path (Join-Path '.agent-setup' 'config.json') }
    if ((-not $repoUrl -or -not $LibraryTokenEnv) -and (Test-Path -LiteralPath $cfgPath) -and $reader) {
        $cfgOut = & $script:PwshExe -NoProfile -File $reader -ConfigPath $cfgPath | Out-String
        if ($LASTEXITCODE -eq 0) { $cfg = ($cfgOut.Trim() | ConvertFrom-Json) }
    }
    if (-not $repoUrl -and $cfg -and $cfg.PSObject -and ($cfg.PSObject.Properties.Name -contains 'agentLibrary')) {
        $al = $cfg.agentLibrary
        if ($al.PSObject -and ($al.PSObject.Properties.Name -contains 'repoUrl') -and $al.repoUrl) {
            $repoUrl = [string]$al.repoUrl
        }
    }
    if (-not $repoUrl -and $LibraryRoot) {
        try {
            $ru = & git -C $LibraryRoot config --get remote.origin.url 2>$null | Out-String
            if ($LASTEXITCODE -eq 0 -and $ru.Trim()) { $repoUrl = $ru.Trim() }
        } catch { }
    }
    if (-not $repoUrl) {
        if ($DryRun) { $repoUrl = "(未指定)"; $LibraryTokenEnv = "" }
        else { Exit-NG "LibraryRepo 不明 (-LibraryRepo か設定の agentLibrary.repoUrl)" 2 }
    }

    # --- 認証 (pushTokenEnv > githubTokenEnv > host) ---
    $tokenEnv = $LibraryTokenEnv
    if (-not $tokenEnv -and $cfg -and $cfg.PSObject -and ($cfg.PSObject.Properties.Name -contains 'agentLibrary')) {
        $al = $cfg.agentLibrary
        if ($al.PSObject -and ($al.PSObject.Properties.Name -contains 'pushTokenEnv') -and $al.pushTokenEnv) {
            $tokenEnv = [string]$al.pushTokenEnv
        } elseif ($al.PSObject -and ($al.PSObject.Properties.Name -contains 'githubTokenEnv') -and $al.githubTokenEnv) {
            $tokenEnv = [string]$al.githubTokenEnv
        }
    }
    $token = if ($tokenEnv) { Get-EnvValue $tokenEnv } else { "" }
    $authHow = "host"
    $extraArgs = @()
    if ($token) {
        $extraArgs = @('-c', ("http.extraHeader=Authorization: Bearer " + $token))
        $authHow = "token-extraHeader"
    }
    Write-Output ("auth: {0} (repo={1} branch={2})" -f $authHow, $repoUrl, $branch)

    # --- 作業 clone 解決 ---
    $work = ""
    $isTemp = $false
    if ($LibraryRoot) {
        if (-not (Test-Path -LiteralPath (Join-Path $LibraryRoot '.git'))) { Exit-NG "LibraryRoot が git リポジトリでない: $LibraryRoot" 1 }
        $work = (Resolve-Path -LiteralPath $LibraryRoot).Path
        $dirty = & git -C $work status --porcelain 2>$null | Out-String
        if ($dirty.Trim()) { Exit-NG "LibraryRoot に未commitの変更あり。整理して再実行: $work" 1 }
        Write-Output ("[info] 既存 clone を使用 (後片付けなし): $work")
    } else {
        $work = $WorkDir
        if (-not $work) { $work = Join-Path ([IO.Path]::GetTempPath()) ("reflux-" + $slug) }
        if (Test-Path -LiteralPath $work) {
            if ($Force) { Remove-Item -LiteralPath $work -Recurse -Force }
            else { Exit-NG "WorkDir が存在する: $work (-Force で作り直し・-WorkDir で変更)" 1 }
        }
        $isTemp = $true
    }

    # --- 一時 clone 残骸の検出 (表示のみ。-SweepTemp で一括削除) ---
    $leftovers = @(Get-ChildItem -LiteralPath ([IO.Path]::GetTempPath()) -Directory -Filter "reflux-*" -ErrorAction SilentlyContinue)
    if ($leftovers.Count -gt 0) {
        Write-Output "[info] 一時 clone の残骸:"
        foreach ($lo in $leftovers) {
            Write-Output ("  {0} (更新: {1})" -f $lo.FullName, $lo.LastWriteTime.ToString("yyyy-MM-dd HH:mm"))
        }
        if ($SweepTemp -and -not $DryRun) {
            foreach ($lo in $leftovers) {
                Remove-Item -LiteralPath $lo.FullName -Recurse -Force
            }
            Write-Output "[info] 残骸を削除しました (-SweepTemp)"
        } elseif ($SweepTemp) {
            Write-Output "[DRYRUN] 残骸を削除しない"
        }
    }

    if ($DryRun) {
        Write-Output ("[DRYRUN] clone: {0} -> {1}" -f $repoUrl, $work)
        Write-Output ("[DRYRUN] 配置: {0} -> import-knowledge/{1}/" -f $batchAbs, $slug)
        Write-Output ("[DRYRUN] push しない: branch={0}" -f $branch)
        exit 0
    }
    if (-not $Force) {
        $ans = Read-Host ("push しますか branch={0} repo={1} [y/N]" -f $branch, $repoUrl)
        if ($ans -ne 'y' -and $ans -ne 'Y') { Write-Output "中止した"; exit 0 }
    }

    if ($isTemp) {
        & git clone @extraArgs $repoUrl $work 2>&1 | Out-String | Write-Output
        if ($LASTEXITCODE -ne 0) { Exit-NG "clone 失敗: $repoUrl" 1 }
    }
    $destBatch = Join-Path $work (Join-Path 'import-knowledge' $slug)
    if (-not (Test-Path -LiteralPath $destBatch)) { New-Item -ItemType Directory -Path $destBatch -Force | Out-Null }
    # NOTE: ワイルドカード展開のため -LiteralPath ではなく -Path を使う
    Copy-Item -Path (Join-Path $batchAbs '*') -Destination $destBatch -Recurse -Force
    & git -C $work checkout -b $branch 2>&1 | Out-String | Write-Output
    if ($LASTEXITCODE -ne 0) { Exit-NG ("ブランチ作成失敗: {0} (clone残: {1}。次回起動時に残骸一覧が表示されます)" -f $branch, $work) 1 }
    # NOTE: import-knowledge/ は .gitignore 除外が前提のため -f で batch 配下のみ強制追加する。
    # 対象を batch ディレクトリに限定し、他の除外ファイルへの波及を防ぐ。
    & git -C $work add -f ("import-knowledge/" + $slug + "/") 2>&1 | Out-String | Write-Output
    & git -C $work -c user.name=agent-setup -c user.email=agent-setup@localhost commit -m ("reflux: " + $Type + " " + $slug) 2>&1 | Out-String | Write-Output
    if ($LASTEXITCODE -ne 0) { Exit-NG ("コミット失敗 (clone残: {0}。次回起動時に残骸一覧が表示されます)" -f $work) 1 }
    if ($branch -match '^(main|master)$') { Exit-NG ("main/master への push は禁止 (clone残: {0}。次回起動時に残骸一覧が表示されます)" -f $work) 1 }
    & git -C $work @extraArgs push origin $branch 2>&1 | Out-String | Write-Output
    if ($LASTEXITCODE -ne 0) { Exit-NG ("push 失敗。ブランチは残してある: {0} (clone残: {1}。次回起動時に残骸一覧が表示されます)" -f $branch, $work) 1 }

    $repoSlug = ""
    if ($repoUrl -match 'github\.com[:/]([^/]+/[^/]+?)(\.git)?$') { $repoSlug = $Matches[1] }
    Write-Output ("branch: {0}" -f $branch)
    if ($repoSlug) {
        Write-Output ("pr: gh pr create --draft --head {0} --base main --repo {1} --title 'reflux: {2} {3}'" -f $branch, $repoSlug, $Type, $slug)
    } else {
        Write-Output ("pr: gh pr create --draft --head {0} --base main --repo <owner/repo> （{1} 宛）" -f $branch, $repoUrl)
    }

    # --- 後片付け ---
    if ($isTemp -and -not $KeepClone) {
        Remove-Item -LiteralPath $work -Recurse -Force
        Write-Output ("[info] 一時 clone を削除: $work")
    } elseif ($isTemp) {
        Write-Output ("[info] 一時 clone を残した (-KeepClone): $work")
    }
    exit 0
}

# ================= project モード (従来) =================
if (-not $Destination) { Exit-NG "project モードは -Destination が必須" 1 }
if (-not (Test-Path -LiteralPath $Destination)) { Exit-NG "Destination が無い: $Destination" 1 }
$destAbs = (Resolve-Path -LiteralPath $Destination).Path
if (-not $ProjectName) { $ProjectName = Split-Path -Leaf $destAbs }

# --- 設定読取り (001 検証子を再利用) ---
$cfgPath = $ConfigPath
if (-not $cfgPath) { $cfgPath = Join-Path $destAbs (Join-Path '.agent-setup' 'config.json') }
$cfg = $null
if ((Test-Path -LiteralPath $cfgPath) -and $reader) {
    $cfgOut = & $script:PwshExe -NoProfile -File $reader -ConfigPath $cfgPath | Out-String
    if ($LASTEXITCODE -eq 0) { $cfg = ($cfgOut.Trim() | ConvertFrom-Json) }
}
if (-not $cfg -or -not $cfg.PSObject -or -not ($cfg.PSObject.Properties.Name -contains 'projectRepo')) {
    Exit-NG "projectRepo が無い。設定ファイルに projectRepo を記載すること" 2
}
$proj = $cfg.projectRepo
$repoUrl = ""
$repoBranch = "main"
$tokenEnv = ""
if ($proj.PSObject.Properties.Name -contains 'repoUrl') { $repoUrl = [string]$proj.repoUrl }
if ($proj.PSObject.Properties.Name -contains 'branch') { $repoBranch = [string]$proj.branch }
if ($proj.PSObject.Properties.Name -contains 'githubTokenEnv') { $tokenEnv = [string]$proj.githubTokenEnv }
if (-not $repoUrl) { Exit-NG "projectRepo.repoUrl が無い" 2 }

# --- バッチディレクトリ ---
$stamp = Get-Date -Format "yyyy-MM-dd"
$batchDir = Join-Path $destAbs (Join-Path "import-knowledge" ($stamp + "-" + $ProjectName))
if (-not (Test-Path -LiteralPath $batchDir)) { New-Item -ItemType Directory -Path $batchDir -Force | Out-Null }

# --- 品質ゲート ---
if (-not $NoVerify) {
    if (-not (Test-Path -LiteralPath $batchCheck)) { Exit-NG "check-import-batch.ps1 が無い" 1 }
    & $script:PwshExe -NoProfile -File $batchCheck -BatchDir $batchDir | Out-String | Write-Output
    if ($LASTEXITCODE -ne 0) { Exit-NG "check-import-batch NG のため中止" 1 }
}

# --- ブランチ番号 ---
if (-not $IssueNumber) {
    $n = 1
    while ($true) {
        $cand = Join-Path $destAbs ("import-knowledge-" + $n)
        $exists = $false
        try {
            & git -C $destAbs rev-parse --verify ("refs/heads/import-knowledge-" + $n) 2>$null | Out-Null
            if ($LASTEXITCODE -eq 0) { $exists = $true }
        } catch { $exists = $false }
        if (-not $exists) { break }
        $n++
    }
    $IssueNumber = [string]$n
}
if ($IssueNumber -notmatch '^\d+$') { Exit-NG "IssueNumber は数値のみ: $IssueNumber" 1 }
$branch = "import-knowledge-" + $IssueNumber

# --- 認証方式の決定・記録 (透明性) ---
$token = if ($tokenEnv) { Get-EnvValue $tokenEnv } else { "" }
$authHow = "none"
$extraArgs = @()
if ($token) {
    $extraArgs = @('-c', ("http.extraHeader=Authorization: Bearer " + $token))
    $authHow = "token-extraHeader"
} elseif ($tokenEnv) {
    $authHow = "host"
}
Write-Output ("auth: {0} (repo={1} branch={2})" -f $authHow, $repoUrl, $branch)

if ($DryRun) {
    Write-Output ("[DRYRUN] push しない: branch={0} repo={1}" -f $branch, $repoUrl)
    exit 0
}
if (-not $Force) {
    $ans = Read-Host ("push しますか branch={0} repo={1} [y/N]" -f $branch, $repoUrl)
    if ($ans -ne 'y' -and $ans -ne 'Y') { Write-Output "中止した"; exit 0 }
}

# --- Git 操作 ---
& git -C $destAbs checkout -b $branch 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { Exit-NG "ブランチ作成失敗: $branch" 1 }
& git -C $destAbs add import-knowledge/ 2>&1 | Out-String | Write-Output
& git -C $destAbs -c user.name=agent-setup -c user.email=agent-setup@localhost commit -m ("import: add knowledge from " + $ProjectName) 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { Exit-NG "コミット失敗(変更が無い可能性)。ブランチは残してある: $branch" 1 }
& git -C $destAbs @extraArgs push origin $branch 2>&1 | Out-String | Write-Output
if ($LASTEXITCODE -ne 0) { Exit-NG "push 失敗。ブランチは残してある: $branch" 1 }

Write-Output ("branch: {0}" -f $branch)
Write-Output ("pr: gh pr create --head {0} --repo <owner/repo> （{1} で実行）" -f $branch, $repoUrl)
exit 0
