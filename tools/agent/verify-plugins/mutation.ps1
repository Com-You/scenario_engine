# Mutation Testing Plugin
# UTF-8 BOM required for PS5.1 compatibility

# 1. Config existence check
$configPath = Join-Path (Get-Location) "docs\mutation-config.json"
if (-not (Test-Path -LiteralPath $configPath)) {
    Invoke-Skipped "plugin:mutation" "config 未設置"
    return
}

# 2. Policy check (D11: mutation requires explicit on/release-active)
if (-not $script:policyEnabled -or -not $script:PluginPolicies.ContainsKey("mutation")) {
    # D11: mutation は明示ポリシー必須。policy にエントリが無い（または破損で無視された）場合は SKIP
    Invoke-Skipped "plugin:mutation" "policy 未指定（mutation は明示 on 必須）"
    return
}

$effectivePolicy = [string]$script:PluginPolicies["mutation"]

# Execution decision based on policy value directly:
# - No entry → SKIP (handled above)
# - off → SKIP
# - on → execute
# - release → execute only if Phase is release
if ($effectivePolicy -eq "off") {
    Invoke-Skipped "plugin:mutation" "policy:off"
    return
} elseif ($effectivePolicy -eq "release") {
    if ($Phase -ne "release") {
        Invoke-Skipped "plugin:mutation" "policy:release"
        return
    }
} elseif ($effectivePolicy -ne "on") {
    # Unknown policy value → SKIP
    Invoke-Skipped "plugin:mutation" "policy:$effectivePolicy"
    return
}
# else: $effectivePolicy -eq "on" → execute

# 3. Load config and check adapter availability
$config = Get-Content $configPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
if (-not $config -or -not $config.adapter -or -not $config.adapter.command) {
    Invoke-Skipped "plugin:mutation" "アダプタ未設定"
    return
}

$adapterCmd = $config.adapter.command
$adapterArgs = @()
if ($config.adapter.args) { $adapterArgs = @($config.adapter.args) }

# Check command exists
if (-not (Test-CommandExists $adapterCmd)) {
    Invoke-Skipped "plugin:mutation" "アダプタ未設定"
    return
}

# Check script path if args[0] is a .ps1 file
if ($adapterArgs.Count -gt 0 -and $adapterArgs[0] -match '\.ps1$') {
    if ([IO.Path]::IsPathRooted($adapterArgs[0])) {
        $scriptPath = $adapterArgs[0]
    } else {
        $scriptPath = Join-Path (Get-Location) $adapterArgs[0]
    }
    if (-not (Test-Path -LiteralPath $scriptPath)) {
        Invoke-Skipped "plugin:mutation" "アダプタ未設定"
        return
    }
}

# 4. Invoke adapter via Invoke-Step
$outDir = Join-Path (Get-Location) ".agent-tmp\mutation"
$adapterArgsFull = @($adapterArgs) + @("-Config", $configPath, "-OutDir", $outDir)

# powershell.exe にスクリプトパスを直接渡すと -Command 構文として結合され、スペース入り引数が再クォートされずに分断されるため、-File を付けて起動する
if ($adapterCmd -eq "powershell" -or $adapterCmd -eq "powershell.exe" -or $adapterCmd -eq "pwsh") {
    if ($adapterArgs.Count -gt 0 -and $adapterArgs[0] -match '\.ps1$' -and $adapterArgs -notcontains "-File") {
        $adapterArgsFull = @("-NoProfile", "-File") + $adapterArgsFull
    }
}

Invoke-Step "mutation: $adapterCmd" {
    & $adapterCmd $adapterArgsFull
}

# Check adapter exit code
if ($global:LASTEXITCODE -ne 0) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "アダプタ失敗" }
    return
}

# 5. Parse and validate report.json
$reportPath = Join-Path $outDir "report.json"
if (-not (Test-Path -LiteralPath $reportPath)) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "レポート不正" }
    return
}

$report = Get-Content $reportPath -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
if (-not $report) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "レポート不正" }
    return
}

# Consistency checks (all violations = NG "レポート不正")
$invalidReport = $false
$warnings = @()

# Check 1: schema == mutation-report/1
if ($report.schema -ne "mutation-report/1") {
    $invalidReport = $true
}

# Status decision (MAJOR-1/H-2): 既知 status のみ受け付ける。
# baseline-failed / skipped-budget / skipped-* は整合チェック前に SKIP。
# completed は整合チェックへ進む。未知 status は NG「レポート不正」。
$status = if ($report.status) { [string]$report.status } else { "" }

# Row 6: status=baseline-failed
if ($status -eq "baseline-failed") {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:mutation" "ベースラン失敗（正常状態でテスト失敗・スコア無効）"
    return
}

# Row 7: status=skipped-budget / skipped-* (adapter 正常系 skip)
if ($status -eq "skipped-budget" -or $status -like "skipped-*") {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:mutation" $status
    return
}

# H-2/design 2.2: 未知 status は NG「レポート不正」
if ($status -ne "completed") {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "レポート不正" }
    return
}

# Check 2: summary.total == killed+survived+timeout+invalid+untestable+notRun
$summary = $report.summary
if (-not $summary) {
    $invalidReport = $true
} else {
    $calculatedTotal = 0
    $calculatedTotal += if ($summary.killed) { $summary.killed } else { 0 }
    $calculatedTotal += if ($summary.survived) { $summary.survived } else { 0 }
    $calculatedTotal += if ($summary.timeout) { $summary.timeout } else { 0 }
    $calculatedTotal += if ($summary.invalid) { $summary.invalid } else { 0 }
    $calculatedTotal += if ($summary.untestable) { $summary.untestable } else { 0 }
    $calculatedTotal += if ($summary.notRun) { $summary.notRun } else { 0 }
    
    if ($summary.total -ne $calculatedTotal) {
        $invalidReport = $true
    }
}

# Check 3: list lengths match summary counts
# [スコープ修正: 方案A(最小差分)] チェック用スクリプトブロックを `& $sb args`
# （子スコープ実行）で呼ぶと、ブロック内の $invalidReport への代入や
# $allIds への += が子スコープに閉じ込められ、親スコープ（このスクリプト本体）
# の状態は変わらないままになる。`. $sb args`（ドット呼び出し）は現在スコープで
# 実行されるため代入が持続する。集計変数を $script: に散らばらせる（方案B）より
# 差分が最小で、ブロック定義・呼び出し箇所の対応も自明なため方案Aを採用。
$checkListLength = {
    param($listName, $summaryName)
    $list = $report.$listName
    $expected = if ($summary.$summaryName) { $summary.$summaryName } else { 0 }
    $actual = if ($list) { @($list).Count } else { 0 }
    if ($actual -ne $expected) { $invalidReport = $true }
}

. $checkListLength "survivors" "survived"
. $checkListLength "timeouts" "timeout"
. $checkListLength "untestableList" "untestable"
. $checkListLength "notRunList" "notRun"
. $checkListLength "invalidList" "invalid"

# Check 4: mutant ID uniqueness
# （上記と同じ方案A: `& $collectIds` だと $allIds += が子スコープに書かれ、
# 親の $allIds が空のまま → 重複 ID チェックが常に不発する。ドット呼び出しで修正。）
$allIds = @()
$collectIds = {
    param($listName)
    $list = $report.$listName
    if ($list) {
        foreach ($item in $list) {
            if ($item.id) { $allIds += $item.id }
        }
    }
}
. $collectIds "survivors"
. $collectIds "timeouts"
. $collectIds "untestableList"
. $collectIds "notRunList"
. $collectIds "invalidList"

if ($allIds.Count -gt 0) {
    $uniqueIds = $allIds | Select-Object -Unique
    if ($allIds.Count -ne $uniqueIds.Count) {
        $invalidReport = $true
    }
}

# Check 5: survivors[].file matches config include (glob)
if ($config.include -and $report.survivors) {
    $includePatterns = @($config.include)
    foreach ($survivor in $report.survivors) {
        $file = $survivor.file
        if ($file) {
            # MINOR-3: Windows アダプタの \ 区切り対策 — survivor の file と
            # パターンの双方を / に正規化してから -like 照合する
            $file = $file -replace '\\', '/'
            $matched = $false
            foreach ($pattern in $includePatterns) {
                # PowerShell -like matching (case-insensitive by default).
                # Note: with -like, '*' also spans path separators
                # (e.g. 'src/*.ps1' matches 'src/sub/a.ps1' too), so
                # directory depth needs no special case. '/**/' (and a
                # leading '**/') collapses so 'src/**/*.ps1' also matches
                # 'src/a.ps1'; any remaining '**' collapses to '*'.
                $likePattern = ($pattern -replace '\\', '/')
                $likePattern = ($likePattern -replace '/\*\*/', '/') -replace '^\*\*/', ''
                $likePattern = ($likePattern -replace '\*\*', '*')
                if ($file -like $likePattern) {
                    $matched = $true
                    break
                }
            }
            if (-not $matched) {
                $invalidReport = $true
                break
            }
        }
    }
}

if ($invalidReport) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "レポート不正" }
    return
}

# Check 6: score recalculation (D9)
$total = if ($summary.total) { $summary.total } else { 0 }
$killed = if ($summary.killed) { $summary.killed } else { 0 }
$untestable = if ($summary.untestable) { $summary.untestable } else { 0 }
$invalid = if ($summary.invalid) { $summary.invalid } else { 0 }
$notRun = if ($summary.notRun) { $summary.notRun } else { 0 }

# equivalent ∩ survivors
# D5: equivalent は config の手動リスト（design §2.3 config 書式）
$equivalentIds = @()
if ($config.equivalent) { $equivalentIds = @($config.equivalent) }
$survivorIds = @()
if ($report.survivors) { $survivorIds = @($report.survivors | ForEach-Object { $_.id }) }
$equivSurvivors = $equivalentIds | Where-Object { $survivorIds -contains $_ }
$equivSurvivorCount = @($equivSurvivors).Count

$denominator = $total - $untestable - $invalid - $notRun - $equivSurvivorCount

if ($total -eq 0 -or $denominator -le 0) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "ミュータント0件／スコア分母0（include を確認）" }
    return
}

$recalculatedScore = $killed / $denominator
if ($recalculatedScore -lt 0 -or $recalculatedScore -gt 1) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "レポート不正" }
    return
}

# Check 7: report.score display only (warning on mismatch)
if ($summary.score -and [math]::Abs($summary.score - $recalculatedScore) -gt 0.001) {
    $warnings += "スコア不一致: report=$($summary.score) 再計算=$([math]::Round($recalculatedScore, 3))"
}

# Check 8: equivalent contains non-survived (warning) — 対象は config.equivalent
if ($config.equivalent) {
    $allMutantIds = @($allIds)
    foreach ($eqId in $config.equivalent) {
        if ($allMutantIds -notcontains $eqId -or @($report.survivors | Where-Object { $_.id -eq $eqId }).Count -eq 0) {
            $warnings += "equivalent に survived 以外の ID が含まれます: $eqId"
        }
    }
}

# Check 9: timeout ratio > 20% (warning)
if ($summary.timeout -and $total -gt 0) {
    $timeoutRatio = $summary.timeout / $total
    if ($timeoutRatio -gt 0.2) {
        $warnings += "タイムアウト比率が 20% 超 ($([math]::Round($timeoutRatio * 100, 1))%) — スコア信頼性低下"
    }
}

# Check 10: cleanup.failed non-empty (warning)
if ($report.cleanup -and $report.cleanup.failed -and $report.cleanup.failed.Count -gt 0) {
    $warnings += "分離環境の残骸あり: $($report.cleanup.failed.Count) 件"
}

# Output warnings
foreach ($w in $warnings) {
    Write-Host "[warn] $w" -ForegroundColor Yellow
}

# 6. Decision table implementation (14 rows)
# ($status 判定はレポート解析の最前面に移動済み)
$threshold = if ($config.threshold -ne $null) { $config.threshold } else { $null }

# MINOR-1: threshold 範囲チェック（null 以外の場合）
if ($threshold -ne $null -and ($threshold -lt 0 -or $threshold -gt 1)) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "config 不正: threshold 範囲外" }
    return
}

$truncated = if ($report.budget -and $report.budget.truncated) { $true } else { $false }

# Row 10: truncated=false・threshold=null → OK
if (-not $truncated -and $threshold -eq $null) {
    $global:LASTEXITCODE = 0
    $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[OK]"; Detail = "score=$([math]::Round($recalculatedScore, 3))" }
    return
}

# Row 11: truncated=false・thresholdあり・score≥閾値 → OK
if (-not $truncated -and $threshold -ne $null) {
    if ($recalculatedScore -ge $threshold) {
        $global:LASTEXITCODE = 0
        $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[OK]"; Detail = "score=$([math]::Round($recalculatedScore, 3)) ≥ threshold=$threshold" }
    } else {
        $global:LASTEXITCODE = 1
        $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "score 未満: $([math]::Round($recalculatedScore, 3)) < $threshold" }
    }
    return
}

# Row 12/13/14: truncated=true
if ($truncated) {
    if ($threshold -ne $null) {
        # Row 13: truncated=true・thresholdあり → NG「budget 枠外（score 不信）」
        $global:LASTEXITCODE = 1
        $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "budget 枠外（score 不信）" }
    } else {
        # Row 14: truncated=true・threshold=null → OK「truncated・スコア不信」を明示表示
        $global:LASTEXITCODE = 0
        $script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[OK]"; Detail = "truncated・スコア不信: $([math]::Round($recalculatedScore, 3))" }
    }
    return
}

# Fallback (should not reach here)
$global:LASTEXITCODE = 1
$script:results += [pscustomobject]@{ Step = "plugin:mutation"; Result = "[NG]"; Detail = "判定不能" }