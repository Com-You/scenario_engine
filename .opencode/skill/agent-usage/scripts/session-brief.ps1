<#
.SYNOPSIS
   セッション復元用ブリーフ生成(決定論的・LLM不要)
.DESCRIPTION
   プロジェクトの現状(goal/タスク進捗/直近反復ログ/git/最終verify/警告)を機械的に収集し、
   1画面(目安35行)に圧縮して出力する。ループ各反復の冒頭や新規セッション開始時に、
   loop-spec 全文・反復ログ・git log を個別に読み直す代わりにこの出力だけを読ませることで、
   復元トークンを数千/回 削減しつつ読み漏れを構造的に防ぐ。

   対応する任意入力が無い項目は「-」で示し、決して失敗しない(常時 exit 0)。
   frontmatter 解析は自己完結実装(library/harness/lib/Common.psm1 の ConvertFrom-Frontmatter と同仕様。
   配布単体で動作させるため簡易版を内蔵。変更時は双方を同期すること)
.EXAMPLE
   powershell -File tools\agent\session-brief.ps1
   powershell -File tools\agent\session-brief.ps1 -SpecPath docs\loop\<ゴール名>.md -RecentIters 3
#>
param(
    [string]$ProjectDir = ".",
    # loop-spec のパス。未指定時は docs/loop 配下で最新のもの(retro 除く)を自動選択
    [string]$SpecPath = "",
    # 反復ログの表示行数
    [int]$RecentIters = 2
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location -LiteralPath $ProjectDir

function ConvertFrom-SimpleFrontmatter {
    param([string]$Content)
    $fm = @{}
    if ($Content -match '(?s)\A---\r?\n(.*?)\r?\n---') {
        foreach ($line in ($Matches[1] -split "`r`n|`n")) {
            if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$') {
                $k = $Matches[1].ToLowerInvariant()
                if (-not $fm.ContainsKey($k)) { $fm[$k] = $Matches[2].Trim() }
            }
        }
    }
    return $fm
}

# --- spec 特定 ---
if (-not $SpecPath) {
    $loopDir = "docs\loop"
    if (Test-Path -LiteralPath $loopDir) {
        $cand = @(Get-ChildItem -LiteralPath $loopDir -Filter *.md -ErrorAction SilentlyContinue |
            Where-Object {
                $_.Name -notlike "*-retro.md" -and
                $_.Name -notlike "*-board.md" -and
                $_.Name -notlike "*-iterations.md"
            } | Sort-Object LastWriteTime -Descending)
        if ($cand.Count -gt 0) { $SpecPath = $cand[0].FullName }
    }
}
$specFm = @{}
$specContent = ""
if ($SpecPath -and (Test-Path -LiteralPath $SpecPath)) {
    try { $specContent = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $SpecPath), [Text.Encoding]::UTF8) } catch { }
    if ($specContent) { $specFm = ConvertFrom-SimpleFrontmatter -Content $specContent }
}

# --- 出力 ---
Write-Host "=== Session Brief ==="
$goal = if ($specFm.ContainsKey('goal') -and $specFm['goal']) { $specFm['goal'] } else { "-" }
$level = if ($specFm.ContainsKey('level')) { $specFm['level'] } else { "-" }
$status = if ($specFm.ContainsKey('status')) { $specFm['status'] } else { "-" }
Write-Host ("spec   : {0} | level={1} | status={2}" -f $goal, $level, $status)

# タスク進捗(docs/tasks/** の frontmatter status 集計)
$counts = @{ todo = 0; in_progress = 0; done = 0; unknown = 0 }
$next = New-Object System.Collections.Generic.List[string]
if (Test-Path -LiteralPath "docs\tasks") {
    foreach ($t in (Get-ChildItem "docs\tasks" -Recurse -Filter *.md -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne "_waves.md" })) {
        $raw = ""
        try { $raw = [IO.File]::ReadAllText($t.FullName, [Text.Encoding]::UTF8) } catch { continue }
        $tfm = ConvertFrom-SimpleFrontmatter -Content $raw
        $st = "$($tfm['status'])".ToLowerInvariant()
        if ($counts.ContainsKey($st)) { $counts[$st]++ } else { $counts.unknown++ }
        $tid = if ($tfm.ContainsKey('id') -and $tfm['id']) { $tfm['id'] } else { $t.BaseName }
        if (($st -eq 'in_progress' -or $st -eq 'todo') -and $next.Count -lt 3) {
            $next.Add(("{0} ({1})" -f $tid, $st))
        }
    }
}
Write-Host ("tasks  : total={0} done={1} in_progress={2} todo={3} other={4}" -f `
        ($counts.todo + $counts.in_progress + $counts.done + $counts.unknown), $counts.done, $counts.in_progress, $counts.todo, $counts.unknown)
if ($next.Count -gt 0) { Write-Host ("next   : {0}" -f ($next.ToArray() -join " / ")) }

# 直近の反復ログ行: 分離ファイル(<stem>-iterations.md)優先、無ければ loop-spec 内表(旧形式互換)
$iterLogContent = ""
$iterLogLabel = ""
if ($SpecPath -and (Test-Path -LiteralPath $SpecPath)) {
    try {
        $specResolved = (Resolve-Path -LiteralPath $SpecPath).ProviderPath
        $stem = [IO.Path]::GetFileNameWithoutExtension($specResolved)
        $iterCandidate = Join-Path (Split-Path -Parent $specResolved) ($stem + "-iterations.md")
        if (Test-Path -LiteralPath $iterCandidate) {
            $iterLogContent = [IO.File]::ReadAllText($iterCandidate, [Text.Encoding]::UTF8)
            $iterLogLabel = [IO.Path]::GetFileName($iterCandidate)
        }
    } catch { }
}
if (-not $iterLogContent -and $specContent) {
    $iterLogContent = $specContent
    $iterLogLabel = "loop-spec"
}
if ($iterLogContent) {
    $logRows = @($iterLogContent -split "`r?`n" | Where-Object { $_ -match '^\|\s*\d+\s*\|' })
    if ($logRows.Count -gt 0) {
        $take = [Math]::Min($RecentIters, $logRows.Count)
        Write-Host ("recent : " + (($logRows[($logRows.Count - $take)..($logRows.Count - 1)] | ForEach-Object { ($_ -replace '\s*\|\s*', ' ').Trim(' ', '|') }) -join " // ") + " (from $iterLogLabel)")
    }
}

# git 状態
$inGit = $null
try { $inGit = & git rev-parse --is-inside-work-tree 2>$null } catch { }
if ($LASTEXITCODE -eq 0 -and "$inGit".Trim() -eq "true") {
    $branch = (& git rev-parse --abbrev-ref HEAD 2>$null)
    $dirty = @(& git status --porcelain 2>$null | Where-Object { $_ }).Count
    $lastCommit = (& git log --oneline -1 2>$null)
    Write-Host ("git    : branch={0} dirty={1} last: {2}" -f "$branch", $dirty, "$lastCommit")
} else {
    Write-Host "git    : -(git 管理 外)"
}

# 最終 verify 結果(v6 以降の verify.ps1 が記録。v43〜 steps 内訳。旧 JSON も読める)
$vFile = "docs\.verify-last.json"
if (Test-Path -LiteralPath $vFile) {
    try {
        $v = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $vFile), [Text.Encoding]::UTF8) | ConvertFrom-Json
        $mark = if ([int]$v.exitCode -eq 0) { "OK" } else { "NG" }
        $bits = @()
        if ($v.PSObject.Properties.Name -contains "steps" -and $v.steps) {
            foreach ($s in @($v.steps)) {
                $res = ([string]$s.result) -replace '[\[\]]', ''
                $lab = [string]$s.step
                if ($lab -match 'lint|ruff|vet') { $lab = "lint" }
                elseif ($lab -match 'test|pytest') { $lab = "test" }
                elseif ($lab -eq "mypy") { $lab = "type" }
                elseif ($lab -match 'build') { $lab = "build" }
                $bits += ("{0} {1}" -f $lab, $res)
            }
        }
        $extra = if ($bits.Count -gt 0) { " " + ($bits -join " / ") } else { "" }
        Write-Host ("verify : last={0} (exit={1}, executed={2}, at={3}){4}" -f $mark, $v.exitCode, $v.executed, $v.at, $extra)
    } catch {
        Write-Host "verify : -(記録を読めない)"
    }
} else {
    Write-Host "verify : 未記録(一度 verify.ps1 を実行すると表示される)"
}

# 警告
$alerts = New-Object System.Collections.Generic.List[string]
if ((Test-Path -LiteralPath "AGENTS.md")) {
    $ag = ""
    try { $ag = [IO.File]::ReadAllText((Resolve-Path -LiteralPath "AGENTS.md"), [Text.Encoding]::UTF8) } catch { }
    $hits = ([regex]::Matches($ag, '【要編集】')).Count
    if ($hits -gt 0) { $alerts.Add("AGENTS.md に【要編集】{0} 件残存" -f $hits) }
}
if ($specContent -and $status -notin @('approved', 'done')) {
    $alerts.Add("loop-spec が未承認(status=$status)。反復開始前に approved を取ること")
}
if (-not $specContent) {
    $alerts.Add("loop-spec が見つからない(docs/loop/*.md)")
}
# 閉loop待ち検出(D5: M5相当・status=approved の残留を表示のみで通知。自動変更なし)
if ($specContent -and ("$status").Trim().ToLowerInvariant() -eq 'approved' -and $SpecPath -and (Test-Path -LiteralPath $SpecPath)) {
    try {
        $coResolved = (Resolve-Path -LiteralPath $SpecPath).ProviderPath
        $coStem = [IO.Path]::GetFileNameWithoutExtension($coResolved)
        $coDir = Split-Path -Parent $coResolved
        $coRetro = Test-Path -LiteralPath (Join-Path $coDir ($coStem + "-retro.md"))
        $coIterContent = ""
        $coIterCandidate = Join-Path $coDir ($coStem + "-iterations.md")
        $coIterFallback = $false
        if (Test-Path -LiteralPath $coIterCandidate) {
            $coIterContent = [IO.File]::ReadAllText($coIterCandidate, [Text.Encoding]::UTF8)
        } else {
            # iterations 分離ファイル不在時は spec 本文を代用する(本文中の完了信号言及で誤検知しうるため、通知時は要人確認を付記する)
            $coIterContent = $specContent
            $coIterFallback = $true
        }
        $coRows = @($coIterContent -split "`r?`n" | Where-Object { $_ -match '^\|\s*\d+\s*\|' })
        # 完了信号は frontmatter の completion_signal を参照(既定 LOOP_DONE)。runner の $signal 参照と統一
        $coSignal = "LOOP_DONE"
        if ($specFm.ContainsKey('completion_signal') -and "$($specFm['completion_signal'])".Trim()) { $coSignal = "$($specFm['completion_signal'])".Trim() }
        $coLoopDone = ($coRows.Count -gt 0) -and ($coRows[$coRows.Count - 1] -match [regex]::Escape($coSignal))
        $coGoal = ""
        if ($specFm.ContainsKey('goal')) { $coGoal = "$($specFm['goal'])".Trim() }
        # goal は frontmatter 由来の外部入力のため、不正値(..・区切り・drive 記法)は通知しない
        $coGoalUnsafe = ((-not $coGoal) -or ($coGoal -eq "-") -or ($coGoal -match '\.\.|[\\/:\*\?"<>\|]'))
        if ($coRetro -and $coLoopDone -and (-not $coGoalUnsafe)) {
            $coRoot = (Get-Location).ProviderPath
            $coBaseTasks = Join-Path (Join-Path $coRoot "docs") "tasks"
            $coBaseArchive = Join-Path $coBaseTasks "archive"
            $coDirs = @((Join-Path $coBaseTasks $coGoal), (Join-Path $coBaseArchive $coGoal)) | Where-Object { Test-Path -LiteralPath $_ }
            $coSuffix = ""
            if ($coIterFallback) { $coSuffix += "・iterations要人確認" }
            if ($coDirs.Count -eq 0) {
                $alerts.Add(("閉loop待ち(M5相当・status=approved・verify/costは要人確認{0}・タスク残は要人確認)。人間承認後に status を done へ" -f $coSuffix))
            } else {
                $coOpen = 0
                foreach ($d in $coDirs) {
                    foreach ($t in (Get-ChildItem -LiteralPath $d -Filter *.md -File -ErrorAction SilentlyContinue)) {
                        $coRaw = ""
                        try { $coRaw = [IO.File]::ReadAllText($t.FullName, [Text.Encoding]::UTF8) } catch { continue }
                        $coFm = ConvertFrom-SimpleFrontmatter -Content $coRaw
                        if (-not $coFm.ContainsKey('status') -or -not "$($coFm['status'])".Trim()) { continue }
                        $coSt = "$($coFm['status'])".Trim().ToLowerInvariant()
                        if ($coSt -eq 'todo' -or $coSt -eq 'in_progress') { $coOpen++ }
                    }
                }
                if ($coOpen -eq 0) {
                    $alerts.Add(("閉loop待ち(M5相当・status=approved・verify/costは要人確認{0})。人間承認後に status を done へ" -f $coSuffix))
                }
            }
        }
    } catch { }
}
# Write-Host は stdout リダイレクト時に改行が落ちることがあるため Console.Out を使う
if ($alerts.Count -gt 0) {
    foreach ($a in $alerts.ToArray()) { [Console]::Out.WriteLine(("alert  : {0}" -f $a)) }
} else {
    [Console]::Out.WriteLine("alert  : なし")
}
exit 0
