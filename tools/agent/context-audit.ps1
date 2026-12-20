<#
.SYNOPSIS
  AIエージェント用 コンテキストファイル監査(AGENTS.md / CLAUDE.md / rules の健全性点検)
.DESCRIPTION
  コンテキスト設定ファイルの肥大化・未編集箇所・参照切れを検出する。
  基準: AGENTS.md / CLAUDE.md は 200 行以下推奨。詳細は参照先へ切り出し「地図」化する。
  NG が 1 件でもある場合は終了コード 1。
.EXAMPLE
  .\context-audit.ps1
  .\context-audit.ps1 -ProjectDir C:\path\to\repo
  .\context-audit.ps1 -ProjectDir C:\path\to\library-root -RulesPath library/rules
  .\context-audit.ps1 -IncludeRootMarkdown -ExtraScanDirs "library;docs;bootstrap"
  # ライブラリ向け推奨 ExtraScanDirs: library;docs;bootstrap (import-knowledge は含めない)
#>
param(
    [string]$ProjectDir = ".",
    # rules フォルダの場所(既定: ProjectDir 直下の .agents/rules。無ければ旧 rules/ にフォールバック)。ライブラリ側で検収する場合は library/rules を指定
    [string]$RulesPath = ".agents/rules",
    # ライブラリ側の structure.json version(sync-library 再配布モード等が渡す)。0 なら版整合チェックを省略
    [int]$LibraryVersion = 0,
    # 参照切れ検査の追加走査ディレクトリ(再帰で *.md を収集)。ライブラリ側は library/skills 等を指定。
    # 未指定時はプロジェクト標準配置(.opencode/skill 等 + docs/templates)を自動検出する
    # ライブラリ全体のリンク検査例: "library;docs;bootstrap"
    [string[]]$ExtraScanDirs = @(),
    # ルート直下の *.md(README/CATALOG/CHANGELOG/AGENTS 等)もリンク検査対象に含める
    [switch]$IncludeRootMarkdown,
    # 指定時は $results を JSON ファイルへ書き出す(check-doc-freshness 連携用)
    [string]$JsonOut = "",
    # コンテキスト総量の上限行数(推奨上限・許容上限)
    [int]$BudgetWarnLines = 1500,
    [int]$BudgetMaxLines = 2500
)

$ErrorActionPreference = "Continue"
$results = @()
Set-Location -LiteralPath $ProjectDir
$projRoot = (Resolve-Path -LiteralPath $ProjectDir).Path

# 旧配置(rules/)との後方互換: 新既定 .agents/rules が無く旧 rules/ がある場合のみフォールバック
if ($RulesPath -eq ".agents/rules" -and -not (Test-Path -LiteralPath $RulesPath) -and (Test-Path -LiteralPath "rules")) {
    $RulesPath = "rules"
}

# ExtraScanDirs の正規化(-File 経由では「;」「,」区切りの単一文字列で渡るため分解する)
$scanDirs = @()
foreach ($d in @($ExtraScanDirs)) {
    $scanDirs += @("$d" -split '[;,]' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
}

function Add-Result {
    param([string]$Name, [string]$Status, [string]$Detail)
    $script:results += [pscustomobject]@{ Check = $Name; Result = "[$Status]"; Detail = $Detail }
}

function Get-EstimatedTokens {
    param([string]$Text)
    if (-not $Text) { return 0 }
    # CJK文字(漢字・ひらがな・カタカナ・全角句読点等): 1文字 ≒ 1.2 tokens
    $cjkMatches = [regex]::Matches($Text, '[\p{IsCJKUnifiedIdeographs}\p{IsHiragana}\p{IsKatakana}\u3000-\u303F]')
    # 英数字・単語: 1単語 ≒ 1.3 tokens
    $wordMatches = [regex]::Matches($Text, '\b[A-Za-z0-9_]+\b')
    # 記号(空白以外の非単語・非CJK): 1記号 ≒ 0.5 tokens
    $symbolMatches = [regex]::Matches($Text, '[^\s\w\p{IsCJKUnifiedIdeographs}\p{IsHiragana}\p{IsKatakana}\u3000-\u303F]')
    
    $tokens = ($cjkMatches.Count * 1.2) + ($wordMatches.Count * 1.3) + ($symbolMatches.Count * 0.5)
    return [Math]::Round($tokens)
}

# --- 対象ファイルの存在 ---
foreach ($f in @("AGENTS.md", "CLAUDE.md")) {
    if (Test-Path -LiteralPath $f) {
        Add-Result "存在: $f" "OK" ""
    } elseif ($f -eq "AGENTS.md") {
        Add-Result "存在: $f" "NG" "AGENTS.md が見つかりません"
    } else {
        Add-Result "存在: $f" "OK" "(なし - 省略可)"
    }
}

# --- 行数チェック(200行以下推奨。物理行で数える) ---
foreach ($f in @("AGENTS.md", "CLAUDE.md")) {
    if (Test-Path -LiteralPath $f) {
        $lines = (Get-Content -LiteralPath $f).Count
        if ($lines -le 200) { Add-Result "行数: $f" "OK" "$lines 行" }
        elseif ($lines -le 300) { Add-Result "行数: $f" "WARN" "$lines 行 (200行以下を推奨。詳細の参照先切り出しを検討)" }
        else { Add-Result "行数: $f" "NG" "$lines 行 (肥大化。地図化が必要)" }
    }
}

# --- 【要編集】残留チェック(コンテキスト設定ファイルのみ。説明文での誤検出を避ける) ---
foreach ($f in @("AGENTS.md", "CLAUDE.md") + @((Get-ChildItem $RulesPath -Filter *.md -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name | ForEach-Object { Join-Path $RulesPath $_ }))) {
    if (-not (Test-Path -LiteralPath $f)) { continue }
    $hits = (Select-String -LiteralPath $f -Pattern "【要編集】" -ErrorAction SilentlyContinue)
    if ($hits) {
        Add-Result "未編集箇所" "WARN" "$f に【要編集】が $($hits.Count) 件残っています"
    }
}

# --- rules ファイルの肥大化 ---
if (-not (Test-Path -LiteralPath $RulesPath)) {
    Add-Result "rules フォルダ" "NG" "$RulesPath が見つかりません(監査対象欠落。パス指定ミスの可能性)"
} else {
    foreach ($r in (Get-ChildItem $RulesPath -Filter *.md)) {
        $lines = (Get-Content -LiteralPath $r.FullName).Count
        if ($lines -gt 150) {
            Add-Result "rules 肥大化" "WARN" "$RulesPath/$($r.Name): $lines 行 (150行超。分割またはプルーニングを検討)"
        }
    }
}

# --- 参照切れチェック(md内の相対 .md リンク。URL・アンカーを正しく扱う) ---
# 検査対象: AGENTS.md / CLAUDE.md / .agents/rules/*.md + ExtraScanDirs(またはプロジェクト標準配置の自動検出)
# + IncludeRootMarkdown 時はルート直下 *.md
$linkTargets = @()
foreach ($f in @("AGENTS.md", "CLAUDE.md")) {
    if (Test-Path -LiteralPath $f) { $linkTargets += (Resolve-Path -LiteralPath $f).Path }
}
foreach ($r in (Get-ChildItem $RulesPath -Filter *.md -ErrorAction SilentlyContinue)) { $linkTargets += $r.FullName }
if ($IncludeRootMarkdown) {
    foreach ($m in (Get-ChildItem -LiteralPath (Get-Location).Path -File -Filter *.md -ErrorAction SilentlyContinue)) {
        $linkTargets += $m.FullName
    }
}
if ($scanDirs.Count -gt 0) {
    foreach ($d in $scanDirs) {
        if (Test-Path -LiteralPath $d) {
            foreach ($m in (Get-ChildItem -LiteralPath $d -Recurse -Filter *.md -ErrorAction SilentlyContinue)) { $linkTargets += $m.FullName }
        } else {
            Add-Result "参照切れ走査" "NG" "ExtraScanDirs の指定先が見つかりません: $d"
        }
    }
} else {
    # プロジェクト標準配置の自動検出(スキル配置先 + doc-templates)
    foreach ($loc in @(".opencode\skill", ".agents\skills", ".claude\skills", ".cursor\skills", ".codex\skills", "docs\templates")) {
        $p = Join-Path (Get-Location).Path $loc
        if (Test-Path -LiteralPath $p) {
            foreach ($m in (Get-ChildItem -LiteralPath $p -Recurse -Filter *.md -ErrorAction SilentlyContinue)) { $linkTargets += $m.FullName }
        }
    }
}
$projRoot = (Resolve-Path -LiteralPath $ProjectDir).Path
$checkedLinks = @($linkTargets | Sort-Object -Unique)
foreach ($f in $checkedLinks) {
    if (-not (Test-Path -LiteralPath $f)) { continue }
    $content = Get-Content -LiteralPath $f -Raw
    foreach ($mm in [regex]::Matches($content, '\]\(([^)]+)\)')) {
        $link = $mm.Groups[1].Value.Trim()
        # URL・メール等は対象外
        if ($link -match '^(https?://|mailto:|#)') { continue }
        # アンカー部分(#以降)を除いたファイルパスのみ検査
        $filePart = ($link -split '#')[0]
        if (-not $filePart -or $filePart -notlike "*.md") { continue }
        # 2段解決: ①記述ファイルからの相対(テンプレート間参照)②プロジェクト/リポジトリルートからの相対(SKILL 内の docs/... 記述)。どちらかに実在すれば OK
        # NOTE: root-relative fallback is skipped for links starting with '..'.
        # Join-Path does not resolve '..', so root-joined '..' links escape the base path
        # (e.g. <root>/../../../../docs/... in containers). The file-relative
        # candidate is authoritative for such links.
        $relToFile = Join-Path (Split-Path -Parent $f) ($filePart -replace "/", "\")
        $found = $false
        if (Test-Path -LiteralPath $relToFile) { $found = $true }
        if (-not $found -and $filePart -notmatch '^\.\.(/|\\)') {
            $relToRoot = Join-Path $projRoot ($filePart -replace "/", "\")
            if (Test-Path -LiteralPath $relToRoot) { $found = $true }
        }
        if (-not $found) {
            Add-Result "参照切れ" "WARN" "$([System.IO.Path]::GetFileName($f)) -> $filePart が見つかりません"
        }
    }
}

# --- 導入版の整合チェック(.library-version があれば読む) ---
$verFile = Join-Path (Join-Path $ProjectDir "docs\templates") ".library-version"
if (-not (Test-Path -LiteralPath $verFile)) {
    if ((Test-Path -LiteralPath (Join-Path $ProjectDir "docs"))) {
        Add-Result "導入版記録" "WARN" "docs/templates/.library-version が無い(v2 未満で導入。sync-library 再配布モードで解消)"
    }
} else {
    try {
        $verInfo = [System.IO.File]::ReadAllText($verFile, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
        $partialSuffix = ""
        if ($verInfo.PSObject.Properties.Name -contains 'partialVersion' -and $verInfo.partialVersion) {
            $remCount = if ($verInfo.PSObject.Properties.Name -contains 'remainingDiffCount') { "$($verInfo.remainingDiffCount)" } else { "0" }
            $partialSuffix = " (部分適用目標 v$($verInfo.partialVersion), 残差分 $remCount件)"
        }
        if ($LibraryVersion -gt 0) {
            if ([int]$verInfo.structureVersion -eq $LibraryVersion) {
                Add-Result "導入版整合" "OK" "プロジェクト v$($verInfo.structureVersion) = ライブラリ v$LibraryVersion$partialSuffix"
            } else {
                Add-Result "導入版整合" "WARN" "プロジェクト v$($verInfo.structureVersion) ≠ ライブラリ v$LibraryVersion$partialSuffix(sync-library 再配布モードで更新を検討)"
            }
        } else {
            Add-Result "導入版記録" "OK" "v$($verInfo.structureVersion) ($($verInfo.installedAt))$partialSuffix"
        }
    } catch {
        Add-Result "導入版記録" "NG" ".library-version を読めません: $_"
    }
}

# --- コンテキスト予算監査 (常時読込コンテキスト総量・概算トークン・処方箋生成) ---
$budgetFiles = @()
foreach ($f in @("AGENTS.md", "CLAUDE.md")) {
    if (Test-Path -LiteralPath $f) { $budgetFiles += (Resolve-Path -LiteralPath $f).Path }
}
if (Test-Path -LiteralPath $RulesPath) {
    foreach ($r in (Get-ChildItem $RulesPath -Filter *.md -ErrorAction SilentlyContinue)) {
        $budgetFiles += $r.FullName
    }
}

$budgetItems = @()
$totalBudgetLines = 0
$totalBudgetTokens = 0

foreach ($bf in ($budgetFiles | Sort-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $bf)) { continue }
    $content = Get-Content -LiteralPath $bf -Raw -ErrorAction SilentlyContinue
    $lineCount = @(Get-Content -LiteralPath $bf).Count
    $tok = Get-EstimatedTokens $content
    $relName = if ($projRoot -and $bf.StartsWith($projRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
        $bf.Substring($projRoot.Length).TrimStart('\', '/')
    } else {
        $bf
    }
    $budgetItems += [pscustomobject]@{
        Path = ($relName -replace '\\', '/')
        Lines = $lineCount
        Tokens = $tok
    }
    $totalBudgetLines += $lineCount
    $totalBudgetTokens += $tok
}

# 予算ステータス判定
$budgetStatus = "OK"
$excessLines = 0
$budgetDetail = "$totalBudgetLines 行 / 推定約 $totalBudgetTokens tokens (上限 $BudgetMaxLines 行)"
if ($totalBudgetLines -gt $BudgetMaxLines) {
    $budgetStatus = "NG"
    $excessLines = $totalBudgetLines - $BudgetMaxLines
    $budgetDetail = "$totalBudgetLines 行 / 推定約 $totalBudgetTokens tokens (上限 $BudgetMaxLines 行を $excessLines 行超過。地図化・外部参照化が必要)"
} elseif ($totalBudgetLines -gt $BudgetWarnLines) {
    $budgetStatus = "WARN"
    $excessLines = $totalBudgetLines - $BudgetWarnLines
    $budgetDetail = "$totalBudgetLines 行 / 推定約 $totalBudgetTokens tokens (推奨 $BudgetWarnLines 行を $excessLines 行超過。スリム化を検討)"
}
Add-Result "コンテキスト総量" $budgetStatus $budgetDetail

# 処方箋 (Remediation Guidance) の生成
$remediations = @()
$topContributors = @($budgetItems | Sort-Object Lines -Descending | Select-Object -First 5 | ForEach-Object {
    $ratio = if ($totalBudgetLines -gt 0) { [Math]::Round(($_.Lines / $totalBudgetLines) * 100, 1) } else { 0 }
    [pscustomobject]@{
        file = $_.Path
        lines = $_.Lines
        tokens = $_.Tokens
        ratioPercent = $ratio
    }
})

# 個別肥大化または予算超過時の処方箋作成 (削減効果の高い上位ファイルにフォーカス)
$candidateRemediations = @()
foreach ($item in ($budgetItems | Sort-Object Lines -Descending)) {
    # 判定対象: 150行超過の個別肥大化、または予算超過時の比較的大規模なファイル(80行以上)
    if ($item.Lines -le 80 -and $item.Lines -le 150) { continue }
    if ($budgetStatus -eq "OK" -and $item.Lines -le 150) { continue }

    $actionType = "extract_to_reference"
    $skill = "rule-authoring"
    $targetLines = 100
    $suggestion = ""

    $fileName = [System.IO.Path]::GetFileName($item.Path)
    if ($item.Lines -gt 150) {
        $actionType = "extract_to_reference"
        $skill = "rule-authoring"
        $targetLines = 100
        $suggestion = "150行を超過しています。詳細なスタイル例・禁止パターン・手順表を docs/references/ へ切り出し、本ファイルを地図化してください。"
    } elseif ($fileName -in @("python.md", "typescript.md", "unity.md", "frontend-submit-guard.md", "python-venv-discipline.md")) {
        $actionType = "make_optional"
        $skill = "sync-library"
        $targetLines = 40
        $suggestion = "本スタックを使用しない場合は optional への切り替え、使用する場合は詳細な記法規律を docs/references/ へ逃がしてください。"
    } elseif ($item.Lines -gt 80) {
        $actionType = "prune_redundant"
        $skill = "rule-authoring"
        $targetLines = 70
        $suggestion = "行数が大きめです。リンターで機械検証可能なフォーマット規定を削除し、AI行動規範のみにスリム化してください。"
    } else {
        continue
    }

    $reduceLines = if ($item.Lines -gt $targetLines) { $item.Lines - $targetLines } else { 0 }
    if ($reduceLines -gt 0) {
        $candidateRemediations += [pscustomobject]@{
            file = $item.Path
            currentLines = $item.Lines
            targetLines = $targetLines
            reduceLines = $reduceLines
            actionType = $actionType
            recommendedSkill = $skill
            suggestion = $suggestion
        }
    }
}
# 削減見込みの大きい順に最大 5 件を推奨アクションとして選出
$remediations = @($candidateRemediations | Sort-Object reduceLines -Descending | Select-Object -First 5)

# --- 任意 JSON 出力 ---
if ($JsonOut) {
    $jsonPath = $JsonOut
    if (-not [System.IO.Path]::IsPathRooted($jsonPath)) {
        $jsonPath = Join-Path (Get-Location).Path $JsonOut
    }
    $parent = Split-Path -Parent $jsonPath
    if ($parent -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }
    $payload = @($results | ForEach-Object {
        $sev = $_.Result -replace '[\[\]]', ''
        $obj = [ordered]@{ id = "context-audit"; severity = $sev; check = $_.Check; detail = $_.Detail }
        if ($_.Check -eq "コンテキスト総量") {
            $obj["budget"] = [ordered]@{
                totalLines = $totalBudgetLines
                totalTokensEst = $totalBudgetTokens
                status = $budgetStatus
                thresholdWarn = $BudgetWarnLines
                thresholdMax = $BudgetMaxLines
                excessLines = $excessLines
                topContributors = $topContributors
                remediations = $remediations
            }
        }
        [pscustomobject]$obj
    })
    [System.IO.File]::WriteAllText($jsonPath, ($payload | ConvertTo-Json -Depth 5), [System.Text.UTF8Encoding]::new($false))
}

# --- サマリ表示 ---
Write-Host "`n=== Context Audit Summary ===" -ForegroundColor Cyan
$results | Format-Table Check, Result, Detail -AutoSize -Wrap
$ng = @($results | Where-Object { $_.Result -eq "[NG]" }).Count
$warn = @($results | Where-Object { $_.Result -eq "[WARN]" }).Count
$ok = @($results | Where-Object { $_.Result -eq "[OK]" }).Count
Write-Host "OK: $ok / WARN: $warn / NG: $ng"

# 処方箋ガイダンス表示 (エージェント自律修正用)
if ($remediations.Count -gt 0 -or $budgetStatus -ne "OK") {
    Write-Host "`n=== Context Budget & Remediation Guidance ===" -ForegroundColor Yellow
    Write-Host "常時読込コンテキスト: $totalBudgetLines 行 / 推定約 $totalBudgetTokens tokens (推奨上限: $BudgetWarnLines 行 / 許容上限: $BudgetMaxLines 行)" -ForegroundColor Cyan
    
    if ($topContributors.Count -gt 0) {
        Write-Host "`n【容量上位ファイル Top $($topContributors.Count)】" -ForegroundColor Cyan
        foreach ($top in $topContributors) {
            Write-Host "  - $($top.File): $($top.Lines) 行 (約 $($top.Tokens) tok, 全体の $($top.RatioPercent)%)"
        }
    }
    
    Write-Host "`n【エージェント向け推奨修正アクション (Remediation Guidance)】" -ForegroundColor Yellow
    foreach ($rem in $remediations) {
        Write-Host "  * [$($rem.File)] ($($rem.ActionType))" -ForegroundColor Cyan
        Write-Host "    現状: $($rem.CurrentLines) 行 -> 目標: $($rem.TargetLines) 行 (削減見込み: -$($rem.ReduceLines) 行)"
        Write-Host "    方針: $($rem.Suggestion)"
        Write-Host "    推奨スキル: $($rem.RecommendedSkill)"
    }
}

if ($ng -gt 0) { exit 1 } else { exit 0 }
