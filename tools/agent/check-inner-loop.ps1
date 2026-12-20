<#
.SYNOPSIS
  check-inner-loop.ps1 — ループ内側の規律(REVIEW_SUMMARY 契約 / rewrite 上限 / lessons 注入)を機械検査する
.DESCRIPTION
  multi-agent-pipeline / self-improve-loop が SKILL.md の文章だけで課していた規律のうち、
  機械的に検査できるものを終了コードで返す。「守らせる」ことはできないが「破られたら分かる」ようにする。

  1) REVIEW_SUMMARY スキーマ検証(-ReviewSummary)
     契約の正本は library/skills/multi-agent-pipeline/references/phase-c.md。
     必須フィールドの有無・値域・型を検査し、さらに overall と各カウンタの
     自己矛盾(例: critical_count>0 なのに overall: pass)を NG にする。
     レビュアー(エージェント)の自己申告と自分が出した数値が食い違う状態を検出する。

  2) rewrite 回数の上限検査(-ReviewSummary / -MaxRewrite。既定 2)
     overall: rewrite のときは rewrite_count が必須。上限到達後の再執筆は NG。

  3) lessons 注入の検出(-Lessons [-EmitInjection])
     -EmitInjection: lessons の頻出ランキング上位 N 件から注入ブロックを生成し、
       参照元 lessons の sha256 を埋めてファイルへ保存する(stdout 出し逃げにしない)。
     既定(検査): 注入ブロックが存在し、その source_sha256 が現在の lessons と
       一致するかを検査する。lessons を更新したのに注入ブロックを作り直していない
       =「読み忘れ・注入漏れ」を可視化する。

  終了コード: NG >= 1 なら 1 / 引数不備は 2 / それ以外 0(WARN では落とさない。-Strict で昇格)
.PARAMETER ReviewSummary
  REVIEW_SUMMARY ブロックを含むレビュー出力ファイル(.md / .txt)のパス。
.PARAMETER Lessons
  lessons ファイル(頻出ランキング表を含む .md)のパス。存在しなければ [SKIP]。
.PARAMETER Injection
  注入ブロックのパス。既定は lessons と同じフォルダの lessons-injection.md。
.PARAMETER MaxRewrite
  再執筆の上限回数。既定 2(phase-c.md C-3 の宣言値)。
.PARAMETER TopN
  注入ブロックに載せる頻出ランキングの件数。既定 5。
.PARAMETER EmitInjection
  注入ブロックを生成・上書きする(検査ではなく生成モード)。
.PARAMETER Strict
  WARN を NG として扱う。
.EXAMPLE
  .\check-inner-loop.ps1 -ReviewSummary docs\loop\review-03.md
.EXAMPLE
  .\check-inner-loop.ps1 -Lessons library\domain\コンテンツ制作\lessons.md -EmitInjection
.EXAMPLE
  .\check-inner-loop.ps1 -ReviewSummary docs\loop\review-03.md -Lessons docs\loop\lessons.md
#>
param(
    [string]$ReviewSummary = "",
    [string]$Lessons = "",
    [string]$Injection = "",
    [int]$MaxRewrite = 2,
    [int]$TopN = 5,
    [switch]$EmitInjection,
    [switch]$Strict
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

if (-not $ReviewSummary -and -not $Lessons) {
    Write-Output "[ERROR] -ReviewSummary か -Lessons のどちらかを指定してください。"
    Write-Output "  例: check-inner-loop.ps1 -ReviewSummary docs\loop\review-03.md"
    Write-Output "  例: check-inner-loop.ps1 -Lessons docs\loop\lessons.md -EmitInjection"
    exit 2
}

$script:results = New-Object System.Collections.Generic.List[object]
function Add-R {
    param([string]$Check, [string]$Severity, [string]$Detail = "")
    $script:results.Add([pscustomobject]@{ check = $Check; severity = $Severity; detail = $Detail })
}

function Read-TextFile {
    param([string]$Path)
    return [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
}

function Write-TextFileBom {
    param([string]$Path, [string]$Text)
    $utf8Bom = New-Object System.Text.UTF8Encoding($true)
    [System.IO.File]::WriteAllText($Path, $Text, $utf8Bom)
}

function Get-Sha256 {
    param([string]$Path)
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

# --- REVIEW_SUMMARY スキーマ定義(正本: phase-c.md) ---
# 必須。ドメイン固有の任意フィールドは $optionalFields に列挙する。
$requiredFields = @(
    @{ Name = "overall";          Type = "enum"; Values = @("pass", "polish", "rewrite") },
    @{ Name = "char_count_ok";    Type = "bool" },
    @{ Name = "format_ok";        Type = "bool" },
    @{ Name = "speaker_match";    Type = "bool" },
    @{ Name = "simplified_chars"; Type = "int" },
    @{ Name = "critical_count";   Type = "int" }
)
$optionalFields = @(
    @{ Name = "rewrite_count"; Type = "int" },
    @{ Name = "instant_taps";  Type = "ratio" },
    @{ Name = "clear_taps";    Type = "int" },
    @{ Name = "notes";         Type = "text" }
)

function Test-FieldValue {
    param([hashtable]$Def, [string]$Value)
    switch ($Def.Type) {
        "bool"  { return ($Value -match '^(?i)(true|false)$') }
        "int"   { return ($Value -match '^\d+$') }
        "ratio" { return ($Value -match '^\d+\s*/\s*\d+$') }
        "enum"  { return (@($Def.Values) -contains $Value.ToLowerInvariant()) }
        default { return $true }
    }
}

function Get-ExpectedForm {
    param([hashtable]$Def)
    switch ($Def.Type) {
        "bool"  { return "true|false" }
        "int"   { return "0 以上の整数" }
        "ratio" { return "N/N 形式" }
        "enum"  { return (@($Def.Values) -join "|") }
        default { return "任意文字列" }
    }
}

# =====================================================================
# 1) REVIEW_SUMMARY 検証 + 2) rewrite 上限
# =====================================================================
if ($ReviewSummary) {
    if (-not (Test-Path -LiteralPath $ReviewSummary)) {
        Add-R "REVIEW_SUMMARY" "NG" ("ファイルが存在しない: {0}" -f $ReviewSummary)
    } else {
        $raw = Read-TextFile -Path $ReviewSummary
        $blocks = @([regex]::Matches($raw, '(?s)<!--\s*REVIEW_SUMMARY\s*(.*?)-->'))
        if ($blocks.Count -eq 0) {
            Add-R "REVIEW_SUMMARY" "NG" "REVIEW_SUMMARY ブロックが無い(phase-c.md C-2 の機械可読ブロックを必ず出力する)"
        } elseif ($blocks.Count -gt 1) {
            Add-R "REVIEW_SUMMARY" "NG" ("REVIEW_SUMMARY ブロックが {0} 個ある。どれが判定か機械的に決まらないので 1 個にする" -f $blocks.Count)
        } else {
            $body = $blocks[0].Groups[1].Value
            $fields = @{}
            $dupes = @()
            $badLines = @()
            foreach ($line in ($body -split "`r?`n")) {
                $t = $line.Trim()
                if (-not $t) { continue }
                $kv = [regex]::Match($t, '^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$')
                if (-not $kv.Success) { $badLines += $t; continue }
                $k = $kv.Groups[1].Value.ToLowerInvariant()
                $v = $kv.Groups[2].Value.Trim()
                if ($fields.ContainsKey($k)) { $dupes += $k } else { $fields[$k] = $v }
            }

            # テンプレート記法(overall: pass|polish|rewrite)は雛形。実出力ではないので検査しない
            $overallRaw = ""
            if ($fields.ContainsKey("overall")) { $overallRaw = $fields["overall"] }
            if ($overallRaw -match '\|') {
                Add-R "REVIEW_SUMMARY" "SKIP" "overall が雛形記法(値域そのまま)。テンプレートと判断して検査しない"
            } else {
                foreach ($bl in $badLines) {
                    Add-R "REVIEW_SUMMARY 書式" "NG" ("`key: value` 形式でない行: {0}" -f $bl)
                }
                foreach ($d in ($dupes | Select-Object -Unique)) {
                    Add-R "REVIEW_SUMMARY 書式" "NG" ("フィールド {0} が重複している" -f $d)
                }

                $typeOk = $true
                foreach ($def in $requiredFields) {
                    $n = $def.Name
                    if (-not $fields.ContainsKey($n)) {
                        Add-R ("必須: " + $n) "NG" "必須フィールドが無い(phase-c.md の REVIEW_SUMMARY 契約)"
                        $typeOk = $false
                        continue
                    }
                    if (-not (Test-FieldValue -Def $def -Value $fields[$n])) {
                        Add-R ("値域: " + $n) "NG" ("`{0}` は不正。期待: {1}" -f $fields[$n], (Get-ExpectedForm -Def $def))
                        $typeOk = $false
                        continue
                    }
                    Add-R ("必須: " + $n) "OK" $fields[$n]
                }

                $knownNames = @()
                foreach ($def in $requiredFields) { $knownNames += $def.Name }
                foreach ($def in $optionalFields) { $knownNames += $def.Name }
                foreach ($k in $fields.Keys) {
                    if ($knownNames -contains $k) {
                        $od = @($optionalFields | Where-Object { $_.Name -eq $k })
                        if ($od.Count -eq 1) {
                            if (-not (Test-FieldValue -Def $od[0] -Value $fields[$k])) {
                                Add-R ("値域: " + $k) "NG" ("`{0}` は不正。期待: {1}" -f $fields[$k], (Get-ExpectedForm -Def $od[0]))
                                $typeOk = $false
                            }
                        }
                        continue
                    }
                    Add-R ("スキーマ外: " + $k) "WARN" "契約外フィールド。恒常的に使うなら phase-c.md の任意フィールド節へ追記する"
                }

                # --- 自己矛盾検査(レビュアーの判定と自分が出した数値の整合) ---
                if ($typeOk) {
                    $overall = $fields["overall"].ToLowerInvariant()
                    $crit = [int]$fields["critical_count"]
                    $simp = [int]$fields["simplified_chars"]
                    $flagNames = @("char_count_ok", "format_ok", "speaker_match")
                    $falseFlags = @()
                    foreach ($f in $flagNames) {
                        if ($fields[$f] -match '^(?i)false$') { $falseFlags += $f }
                    }

                    $contradictions = @()
                    if ($overall -eq "pass") {
                        if ($crit -gt 0) { $contradictions += ("critical_count={0}" -f $crit) }
                        if ($simp -gt 0) { $contradictions += ("simplified_chars={0}" -f $simp) }
                        foreach ($f in $falseFlags) { $contradictions += ($f + "=false") }
                    } elseif ($overall -eq "polish") {
                        if ($crit -gt 0) { $contradictions += ("critical_count={0}" -f $crit) }
                    }
                    if ($contradictions.Count -gt 0) {
                        Add-R "判定整合" "NG" ("overall: {0} と矛盾する自己申告値: {1}(重大な指摘が残る判定は rewrite)" -f $overall, ($contradictions -join ", "))
                    } else {
                        Add-R "判定整合" "OK" ("overall: {0}" -f $overall)
                    }

                    # --- rewrite 上限 ---
                    if ($fields.ContainsKey("rewrite_count")) {
                        $rc = [int]$fields["rewrite_count"]
                        if ($rc -gt $MaxRewrite) {
                            Add-R "rewrite 上限" "NG" ("rewrite_count={0} が上限 {1} を超過している。再執筆を続けず、失敗経緯を要約して作り直す(新規セッション)か人間判断へ" -f $rc, $MaxRewrite)
                        } elseif ($overall -eq "rewrite" -and $rc -ge $MaxRewrite) {
                            Add-R "rewrite 上限" "NG" ("rewrite_count={0} で再び rewrite 判定。上限 {1} に達しているため、これ以上の再執筆はしない" -f $rc, $MaxRewrite)
                        } else {
                            Add-R "rewrite 上限" "OK" ("rewrite_count={0} / 上限 {1}" -f $rc, $MaxRewrite)
                        }
                    } elseif ($overall -eq "rewrite") {
                        Add-R "rewrite 上限" "NG" ("overall: rewrite には rewrite_count が必須(上限 {0} の判定材料が無い)" -f $MaxRewrite)
                    } else {
                        Add-R "rewrite 上限" "SKIP" "rewrite_count 未記載(overall が rewrite 以外なら任意)"
                    }
                }
            }
        }
    }
}

# =====================================================================
# 3) lessons 注入の生成 / 検出
# =====================================================================
function Get-LessonsRanking {
    param([string]$Text)
    $rows = New-Object System.Collections.Generic.List[object]
    $lines = $Text -split "`r?`n"
    $headerIdx = -1
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match '^\s*\|.*失敗パターン.*\|\s*$') { $headerIdx = $i; break }
    }
    if ($headerIdx -lt 0) { return $rows }
    for ($i = $headerIdx + 1; $i -lt $lines.Count; $i++) {
        $l = $lines[$i]
        if ($l -match '^\s*\|[\s\-\|:]+\|\s*$') { continue }
        if ($l -notmatch '^\s*\|.*\|\s*$') { break }
        $cells = @($l -split '\|' | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" })
        $name = ""; $count = ""; $measure = ""
        if ($cells.Count -ge 4 -and $cells[0] -match '^\d+$') {
            $name = $cells[1]; $count = $cells[2]; $measure = $cells[3]
        } elseif ($cells.Count -ge 3) {
            $name = $cells[0]; $count = $cells[1]; $measure = $cells[2]
        } else {
            continue
        }
        if (-not $name) { continue }
        $rows.Add([pscustomobject]@{ name = $name; count = $count; measure = $measure })
    }
    return $rows
}

if ($Lessons) {
    if (-not (Test-Path -LiteralPath $Lessons)) {
        Add-R "lessons 注入" "SKIP" ("lessons が存在しない(初期プロジェクト): {0}" -f $Lessons)
    } else {
        $lessonsFull = (Resolve-Path -LiteralPath $Lessons).Path
        if (-not $Injection) {
            $lessonsDir = Split-Path -Parent $lessonsFull
            if (-not $lessonsDir) { $lessonsDir = (Get-Location).Path }
            $Injection = Join-Path $lessonsDir "lessons-injection.md"
        }
        $lessonsHash = Get-Sha256 -Path $lessonsFull

        if ($EmitInjection) {
            $ranking = Get-LessonsRanking -Text (Read-TextFile -Path $lessonsFull)
            if ($ranking.Count -eq 0) {
                Add-R "lessons 注入" "NG" "lessons に頻出ランキング表(「失敗パターン」列を持つ表)が無い。Update-Lessons.ps1 で生成する"
            } else {
                $top = @($ranking | Select-Object -First $TopN)
                $sb = New-Object System.Text.StringBuilder
                [void]$sb.AppendLine("<!-- LESSONS_INJECTION")
                [void]$sb.AppendLine(("source: " + $Lessons.Replace('\', '/')))
                [void]$sb.AppendLine(("source_sha256: " + $lessonsHash))
                [void]$sb.AppendLine(("generated: " + (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")))
                [void]$sb.AppendLine(("top_n: " + $top.Count))
                [void]$sb.AppendLine("-->")
                [void]$sb.AppendLine("")
                [void]$sb.AppendLine("⚠️ 過去に多発した失敗パターン(必ず回避すること):")
                $n = 0
                foreach ($r in $top) {
                    $n++
                    [void]$sb.AppendLine(("{0}. {1}({2}) → {3}" -f $n, $r.name, $r.count, $r.measure))
                }
                Write-TextFileBom -Path $Injection -Text $sb.ToString()
                Add-R "lessons 注入" "OK" ("注入ブロックを生成: {0}({1} 件)。執筆サブエージェント起動プロンプトの末尾に貼ること" -f $Injection, $top.Count)
            }
        } else {
            if (-not (Test-Path -LiteralPath $Injection)) {
                Add-R "lessons 注入" "NG" ("注入ブロックが無い: {0}。`-EmitInjection` で生成し、執筆サブエージェントのプロンプト末尾に貼ること" -f $Injection)
            } else {
                $injRaw = Read-TextFile -Path $Injection
                $hm = [regex]::Match($injRaw, '(?s)<!--\s*LESSONS_INJECTION\s*(.*?)-->')
                if (-not $hm.Success) {
                    Add-R "lessons 注入" "NG" ("{0} に LESSONS_INJECTION ヘッダが無い(手書きは不可。`-EmitInjection` で生成する)" -f $Injection)
                } else {
                    $sm = [regex]::Match($hm.Groups[1].Value, '(?m)^\s*source_sha256:\s*([0-9a-fA-F]{64})\s*$')
                    if (-not $sm.Success) {
                        Add-R "lessons 注入" "NG" ("{0} の source_sha256 が読めない。`-EmitInjection` で作り直す" -f $Injection)
                    } elseif ($sm.Groups[1].Value.ToLowerInvariant() -ne $lessonsHash) {
                        Add-R "lessons 注入" "NG" ("lessons が更新されたのに注入ブロックが古い(注入漏れ)。`-EmitInjection` で作り直してからプロンプトへ貼る: {0}" -f $Injection)
                    } else {
                        Add-R "lessons 注入" "OK" ("注入ブロックが最新の lessons と一致: {0}" -f $Injection)
                    }
                }
            }
        }
    }
}

# =====================================================================
# 集計
# =====================================================================
$ngCount = @($script:results | Where-Object { $_.severity -eq "NG" }).Count
$warnCount = @($script:results | Where-Object { $_.severity -eq "WARN" }).Count
$okCount = @($script:results | Where-Object { $_.severity -eq "OK" }).Count
$skipCount = @($script:results | Where-Object { $_.severity -eq "SKIP" }).Count

Write-Output "=== check-inner-loop ==="
foreach ($r in $script:results) {
    if ($r.detail) {
        Write-Output ("[{0}] {1} — {2}" -f $r.severity, $r.check, $r.detail)
    } else {
        Write-Output ("[{0}] {1}" -f $r.severity, $r.check)
    }
}
Write-Output ("--- OK={0} NG={1} WARN={2} SKIP={3}" -f $okCount, $ngCount, $warnCount, $skipCount)

if ($ngCount -gt 0) { exit 1 }
if ($Strict -and $warnCount -gt 0) { exit 1 }
exit 0
