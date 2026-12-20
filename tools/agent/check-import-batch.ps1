<#
.SYNOPSIS
  check-import-batch.ps1 — import-knowledge 還流バッチの必要十分チェック
.DESCRIPTION
  manifest.md の必須欄・還流ゲート・本文パス実在を検証する。
  type / scope / breaking フィールドのバリデーションをサポートする。
  lessons カテゴリは lessons-delta 相当（パターン表）を要求する。
  終了コード: 0=問題なし / 1=NG あり
.PARAMETER BatchDir
  import-knowledge/YYYY-MM-DD-<proj> のパス
.EXAMPLE
  powershell -File library\harness\check-import-batch.ps1 -BatchDir import-knowledge\2026-09-06-sample
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$BatchDir
)

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

# Write-Check は Common.psm1 が正本(004で昇格)。配置ずれでも動くよう不在時はフォールバック定義する
try {
    # 注意: この1行だけは Common.psm1 読込前のため Join-RepoPath が使えない(従来どおり Join-Path)。
    $libCommon = Join-Path $PSScriptRoot 'lib\Common.psm1'
    if (Test-Path -LiteralPath $libCommon) { Import-Module $libCommon -Force -ErrorAction Stop }
} catch { }
if (-not (Get-Command Write-Check -CommandType Function -ErrorAction SilentlyContinue)) {
    function Write-Check {
        param([string]$Status, [string]$Id, [string]$Detail = '')
        if ($Detail) {
            Write-Output ("[{0}] {1}: {2}" -f $Status, $Id, $Detail)
        } else {
            Write-Output ("[{0}] {1}" -f $Status, $Id)
        }
    }
}

if (-not (Test-Path -LiteralPath $BatchDir)) {
    Write-Check 'NG' 'batch-dir' "存在しない: $BatchDir"
    exit 1
}
$BatchDir = (Resolve-Path -LiteralPath $BatchDir).Path
$ng = 0

$manifestPath = Join-RepoPath $BatchDir 'manifest.md'
if (-not (Test-Path -LiteralPath $manifestPath)) {
    Write-Check 'NG' 'manifest-missing' 'manifest.md が無い。doc-templates/import-knowledge-manifest-template.md から作成すること'
    exit 1
}

$raw = [IO.File]::ReadAllText($manifestPath, [Text.Encoding]::UTF8)
# Candidate ブロック分割（## Candidate:）
$parts = [regex]::Split($raw, '(?m)^##\s+Candidate:\s*')
if ($parts.Count -lt 2) {
    Write-Check 'NG' 'no-candidates' '## Candidate: が1件も無い'
    exit 1
}

$header = $parts[0]
foreach ($field in @('project:', 'date:')) {
    if ($header -notmatch [regex]::Escape($field)) {
        Write-Check 'WARN' 'batch-header' "バッチ先頭に '$field' が無い（推奨）"
    }
}

# ヘッダ部分の type / scope / breaking フィールドチェック（存在時はバリデーション）
if ($header -match '(?m)^-\s*type\s*:\s*(.+)$') {
    $typeVal = ($Matches[1] -split '#')[0].Trim().ToLowerInvariant()
    if ($typeVal -notmatch '^(reflux|enhancement|bugfix)$') {
        Write-Check 'NG' 'invalid-type' "type フィールドの指定が無効です: '$typeVal' (許容値: reflux, enhancement, bugfix)"
        $ng++
    }
}
if ($header -match '(?m)^-\s*scope\s*:\s*(.+)$') {
    $scopeVal = ($Matches[1] -split '#')[0].Trim().ToLowerInvariant()
    if ($scopeVal -notmatch '^(rules|skills|tools|structure|docs)$') {
        Write-Check 'NG' 'invalid-scope' "scope フィールドの指定が無効です: '$scopeVal' (許容値: rules, skills, tools, structure, docs)"
        $ng++
    }
}
if ($header -match '(?m)^-\s*breaking\s*:\s*(.+)$') {
    $breakingVal = ($Matches[1] -split '#')[0].Trim().ToLowerInvariant()
    if ($breakingVal -notmatch '^(yes|no)$') {
        Write-Check 'NG' 'invalid-breaking' "breaking フィールドの指定が無効です: '$breakingVal' (許容値: yes, no)"
        $ng++
    }
}

$requiredKeys = @(
    @{ Key = '出典'; Pattern = '(?m)^-\s*出典\s*:' },
    @{ Key = '要約'; Pattern = '(?m)^-\s*要約\s*:' },
    @{ Key = '推奨カテゴリ'; Pattern = '(?m)^-\s*推奨カテゴリ\s*:' },
    @{ Key = '本文パス'; Pattern = '(?m)^-\s*本文パス\s*:' },
    @{ Key = '案件固有ではない根拠'; Pattern = '(?m)^-\s*案件固有ではない根拠\s*:' }
)
# Gate keys are loaded from gate-keys.json (not inlined) so that Japanese
# literals live in a data file. This avoids parse errors when transports
# mangle non-ASCII characters inside .ps1 sources.
$gateKeysPath = Join-RepoPath $PSScriptRoot "gate-keys.json"
$gateKeys = (Get-Content $gateKeysPath -Raw -Encoding UTF8 | ConvertFrom-Json).gateKeys

for ($i = 1; $i -lt $parts.Count; $i++) {
    $block = $parts[$i]
    $nl = $block.IndexOfAny([char[]]@("`r", "`n"))
    $cid = if ($nl -ge 0) { $block.Substring(0, $nl).Trim() } else { $block.Trim() }
    if (-not $cid) { $cid = "candidate-$i" }

    foreach ($rk in $requiredKeys) {
        if ($block -notmatch $rk.Pattern) {
            Write-Check 'NG' "missing-$($rk.Key)" "Candidate '$cid'"
            $ng++
        }
    }

    $cat = $null
    $mCat = [regex]::Match($block, '(?m)^-\s*推奨カテゴリ\s*:\s*(.+)$')
    if ($mCat.Success) {
        $cat = ($mCat.Groups[1].Value -split '/')[0].Trim().ToLowerInvariant()
        # "rules / skills / ..." 形式や単一語の両対応
        if ($mCat.Groups[1].Value -match '(?i)\b(lessons|rules|skills|phases|doc-templates|domain|harness)\b') {
            $cat = $Matches[1].ToLowerInvariant()
            # 複数語が並ぶテンプレ例をそのまま残している場合は WARN
            if (($mCat.Groups[1].Value -split '[/／,]').Count -gt 3 -and $mCat.Groups[1].Value -match 'rules\s*/\s*skills') {
                Write-Check 'NG' 'category-unselected' "Candidate '$cid': 推奨カテゴリがテンプレの列挙のまま。1つに絞ること"
                $ng++
            }
        }
    }

    foreach ($gk in $gateKeys) {
        $gm = [regex]::Match($block, "(?m)^-\s*$([regex]::Escape($gk))\s*:\s*(.+)$")
        if (-not $gm.Success) {
            Write-Check 'NG' "gate-missing-$gk" "Candidate '$cid'"
            $ng++
            continue
        }
        $ans = $gm.Groups[1].Value.Trim()
        if ($ans -notmatch '^はい') {
            Write-Check 'NG' "gate-not-yes-$gk" "Candidate '$cid': '$ans'（すべて「はい — 根拠」であること）"
            $ng++
        } elseif ($ans -notmatch '—|-|–') {
            Write-Check 'WARN' "gate-no-reason-$gk" "Candidate '$cid': 根拠（— 以降）が無い"
        }
    }

    $mPath = [regex]::Match($block, '(?m)^-\s*本文パス\s*:\s*(.+)$')
    if ($mPath.Success) {
        $rel = $mPath.Groups[1].Value.Trim() -replace '^\./', '' -replace '\\', '/'
        if ($rel -match '[<>]|例:') {
            Write-Check 'NG' 'body-path-placeholder' "Candidate '$cid': 本文パスがプレースホルダ"
            $ng++
        } else {
            $bodyFull = Join-RepoPath $BatchDir ($rel -replace '/', [IO.Path]::DirectorySeparatorChar)
            if (-not (Test-Path -LiteralPath $bodyFull)) {
                Write-Check 'NG' 'body-missing' "Candidate '$cid': $rel"
                $ng++
            } else {
                Write-Check 'OK' 'body-exists' "Candidate '$cid': $rel"
                $bodyText = [IO.File]::ReadAllText($bodyFull, [Text.Encoding]::UTF8)
                # 本文の秘密検査（高精度パターンのみ。manifest 側の粗い検査と違い
                # 素朴語(password 等)は対象外にし、実値形式だけ NG にする。誤検知防止）
                # パターンは scan-secrets.ps1 の highPatterns と同等(SEC-004)。更新時は両方を同期すること。
                $secretPat = '\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b|\bsk-(?:proj-)?[A-Za-z0-9_\-]{20,}\b|\bsk-ant-[A-Za-z0-9_\-]{20,}\b|\bxox[baprs]-[A-Za-z0-9\-]{10,}\b|\bAIza[0-9A-Za-z_\-]{35}\b|\bglpat-[A-Za-z0-9_\-]{15,}\b|\bnpm_[A-Za-z0-9]{36}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b|-----BEGIN (RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----|Bearer\s+[A-Za-z0-9\-._~+/=]{10,}'
                if ($bodyText -match $secretPat) {
                    Write-Check 'NG' 'possible-secret-body' "Candidate '$cid': 本文に秘密情報らしき実値形式"
                    $ng++
                }
                if ($cat -eq 'lessons') {
                    $hasTable = $bodyText -match '(?m)^\|\s*パターン\s*\|'
                    $hasHeader = $bodyText -match 'Lessons Delta|失敗パターン'
                    $hasCounter = $bodyText -match '対策'
                    if (-not ($hasHeader -and $hasCounter)) {
                        Write-Check 'NG' 'lessons-format' "Candidate '$cid': lessons 本文にパターン/対策が無い（lessons-delta-template に従う）"
                        $ng++
                    } elseif (-not $hasTable) {
                        Write-Check 'WARN' 'lessons-no-table' "Candidate '$cid': 表形式（| パターン | ... |）推奨"
                    } else {
                        Write-Check 'OK' 'lessons-format' "Candidate '$cid'"
                    }
                }
            }
        }
    }

    # 粗い秘密・固有名ヒューリスティック
    if ($block -match '(?i)(api[_-]?key|secret|password|Bearer\s+[A-Za-z0-9]|AKIA[0-9A-Z]{16})') {
        Write-Check 'NG' 'possible-secret' "Candidate '$cid': 秘密情報らしき文字列"
        $ng++
    }
}

if ($ng -eq 0) {
    Write-Check 'OK' 'batch' "候補 $(($parts.Count - 1)) 件すべて必要項目を満たす"
    Write-Check 'INFO' 'next' '本配属前に check-import-overlap.ps1 で library との衝突スキャンを実行すること'
    exit 0
} else {
    Write-Check 'NG' 'batch' ("NG {0} 件。テンプレ: doc-templates/import-knowledge-manifest-template.md" -f $ng)
    exit 1
}