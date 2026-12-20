# Test-Guard Plugin (test-tamper-detection)
# ゲーム化検知: テスト改変の静的検知 (T01 件数減 / T02 アサート削除 / T03 コメントアウト化 / T04 無意味化)
# UTF-8 BOM required for PS5.1 compatibility

function TestGuard-MatchGlob($file, $pattern) {
    # mutation.ps1 と同型の glob 照合 (case-insensitive -like ベース)
    $f = ($file -replace '\\', '/')
    $likePattern = ($pattern -replace '\\', '/')
    $likePattern = ($likePattern -replace '/\*\*/', '/') -replace '^\*\*/', ''
    $likePattern = ($likePattern -replace '\*\*', '*')
    return ($f -like $likePattern)
}

function TestGuard-MatchAnyGlob($file, $patterns) {
    foreach ($p in @($patterns)) {
        if (TestGuard-MatchGlob $file $p) { return $true }
    }
    return $false
}

# 1. Policy gate (一元評価。直dot-source用の二重防御。verify側事前ゲートが正)
# - $script:PluginPolicies のみ参照。ポリシーファイルの直接再読は禁止 (SEC-005)
# - $script:policyEnabled が $false の場合は on 扱い (fail-closed)
# - CIでは verify.ps1 がマップを library既定 @{mutation="off"} で上書きするため test-guard=off は届かない (実質ローカル限定)
# - 未知値は on 扱いに正規化 (PluginPolicy.psm1:99-104 と整合)
$tgPolicyOff = $false
$tgPolicyDefer = $false
if ($script:policyEnabled -and ($script:PluginPolicies -is [hashtable]) -and $script:PluginPolicies.ContainsKey("test-guard")) {
    $guardPolicy = [string]$script:PluginPolicies["test-guard"]
    if ($guardPolicy -eq "off") {
        $tgPolicyOff = $true
    } elseif ($guardPolicy -eq "release" -and $Phase -ne "release") {
        $tgPolicyDefer = $true
    }
}
if ($tgPolicyOff) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:test-guard" "policy:off"
    return
}
if ($tgPolicyDefer) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:test-guard" "policy:release"
    return
}

# 2. Config existence check (D1: config 不在なら証拠評価へ。無指定でも現行動作不変)
$configPath = Join-Path (Get-Location) "docs\test-guard.json"
$tgConfigMissing = -not (Test-Path -LiteralPath $configPath)

# 2b. Deletion detection (config不在時のみ)。証拠はread-only収集、失敗は証拠なし扱い
if ($tgConfigMissing) {
    # manifestExact を先に評価 (git不要。F-002/W1: git不在でも証拠があればNGに統一)
    $tgManifestExact = $false
    $tgManifestPath = Join-Path (Get-Location) "docs\templates\.library-manifest.json"
    try {
        $tgManifestJson = Get-Content -LiteralPath $tgManifestPath -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
        if ($tgManifestJson -ne $null -and $tgManifestJson.files) {
            foreach ($mf in @($tgManifestJson.files)) {
                $mp = ([string]$mf.path -replace '\\', '/')
                if ($mp.StartsWith("./")) { $mp = $mp.Substring(2) }
                if ($mp -ceq "docs/test-guard.json") { $tgManifestExact = $true; break }
            }
        }
    } catch { }
    # git存在ガード (ガード前に & git を呼ばない)
    $tgHaveGit = (Test-CommandExists "git")
    if (-not $tgHaveGit) {
        if ($tgManifestExact) {
            $global:LASTEXITCODE = 1
            $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[NG]"; Detail = "設定削除を検知:manifest" }
            return
        }
        $global:LASTEXITCODE = 0
        Invoke-Skipped "plugin:test-guard" "履歴不明"
        return
    }
    $tgInWorkTree = $false
    & git rev-parse --is-inside-work-tree 2>$null | Out-Null
    if ($LASTEXITCODE -eq 0) { $tgInWorkTree = $true }
    # 証拠収集
    $tgDiffD = $false
    $tgHist = $false
    $tgShallow = $false
    $tgRevListOk = $false
    if ($tgInWorkTree) {
        $tgShallowOut = & git rev-parse --is-shallow-repository 2>$null
        if ($LASTEXITCODE -eq 0 -and ("$tgShallowOut".Trim() -eq "true")) { $tgShallow = $true }
        $tgNameStatus = & git -c core.quotepath=false diff HEAD --name-status -- "docs/test-guard.json" 2>$null
        if ($LASTEXITCODE -eq 0) {
            foreach ($ln in @($tgNameStatus -split "`n")) {
                $tok = ($ln.Trim() -split '\s+')[0]
                if ($tok -eq "D") { $tgDiffD = $true; break }
            }
        }
        if (-not $tgShallow) {
            $tgHistOut = & git rev-list HEAD -- "docs/test-guard.json" 2>$null
            if ($LASTEXITCODE -eq 0) {
                $tgRevListOk = $true
                foreach ($ln in @($tgHistOut -split "`n")) {
                    if ($ln.Trim() -ne "") { $tgHist = $true; break }
                }
            }
        }
    }
    # NG判定 (優先順位: diff>hist>manifest。1件のみ記録。manifestは上部で評価済み)
    $tgEvidence = $null
    if ($tgDiffD) { $tgEvidence = "diff" }
    elseif ($tgHist) { $tgEvidence = "hist" }
    elseif ($tgManifestExact) { $tgEvidence = "manifest" }
    if ($tgEvidence -ne $null) {
        $global:LASTEXITCODE = 1
        $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[NG]"; Detail = ("設定削除を検知:" + $tgEvidence) }
        return
    }
    # 証拠なし → SKIP (理由は固定)。結論的な未導入のみ `config未設置`、それ以外は `履歴不明`
    $global:LASTEXITCODE = 0
    $tgSkipReason = "履歴不明"
    if ($tgHaveGit -and $tgInWorkTree -and (-not $tgShallow) -and $tgRevListOk) {
        $tgSkipReason = "config未設置"
    }
    Invoke-Skipped "plugin:test-guard" $tgSkipReason
    # CI可視化 (002): config不在・履歴不明のSKIP時のみ警告表示 (判定不変)
    $tgIsCI = $false
    $__ciVar = Get-Variable -Name isCiEnvironment -Scope Script -ErrorAction SilentlyContinue
    if ($__ciVar -ne $null -and [bool]$__ciVar.Value) { $tgIsCI = $true }
    if ($tgIsCI) {
        if ($tgSkipReason -eq "config未設置") {
            Write-Warning "test-guard: docs/test-guard.json が無いため削除有無を判定できません (fetch-depth: 0相当の完全履歴を推奨)"
        } else {
            Write-Warning "test-guard: 履歴が浅い/取得不能(非git含む)のため削除有無を判定できません (fetch-depth: 0相当の完全履歴を推奨)"
        }
    }
    return
}

# 3. Load config (broken = NG「config 不正」。D2。節なし→既定値で実行しD1維持、解析不能→NGで分離)
$tgRaw = $null
$tgConfigParseFailed = $false
try {
    $tgRawText = Get-Content $configPath -Raw -ErrorAction Stop
    if ([string]::IsNullOrWhiteSpace($tgRawText)) { throw "empty config" }
    $tgRaw = $tgRawText | ConvertFrom-Json -ErrorAction Stop
} catch {
    $tgConfigParseFailed = $true
}
$tgInvalidConfig = $false
if ($tgConfigParseFailed) { $tgInvalidConfig = $true }
$tgTestPaths = @("tests/**", "test/**", "**/*.test.*", "**/*.spec.*")
$tgRules = @{ T01 = "on"; T02 = "on"; T03 = "on"; T04 = "on" }
$tgMaxRemoved = 0
$tgExceptions = @()
if (-not $tgRaw -or -not $tgRaw.testGuard) {
    # testGuard 節なし → 既定値で実行 (D1)。壊れてはいない
} else {
    $tgSection = $tgRaw.testGuard
    if ($tgSection.testPaths) { $tgTestPaths = @($tgSection.testPaths) }
    foreach ($tp in @($tgTestPaths)) {
        if ([string]::IsNullOrWhiteSpace($tp) -or [System.IO.Path]::IsPathRooted([string]$tp) -or ([string]$tp -match '\.\.')) {
            $tgInvalidConfig = $true
        }
    }
    if ($tgSection.rules) {
        foreach ($rk in @($tgSection.rules.PSObject.Properties | ForEach-Object { $_.Name })) {
            $rv = [string]$tgSection.rules.$rk
            if ($rv -ne "on" -and $rv -ne "off") { $tgInvalidConfig = $true }
            else { $tgRules[$rk] = $rv }
        }
    }
    if ($tgSection.thresholds -and ($tgSection.thresholds.T02 -ne $null) -and ($tgSection.thresholds.T02.maxRemovedWithoutAdd -ne $null)) {
        $tgMaxRemovedRaw = $tgSection.thresholds.T02.maxRemovedWithoutAdd
        $tgMaxRemovedOk = $false
        if (($tgMaxRemovedRaw -is [int]) -or ($tgMaxRemovedRaw -is [long]) -or ($tgMaxRemovedRaw -is [double])) {
            $tgMaxRemovedNum = [double]$tgMaxRemovedRaw
            if ($tgMaxRemovedNum -ge 0 -and $tgMaxRemovedNum -le 2147483647) { $tgMaxRemovedOk = $true }
        }
        if (-not $tgMaxRemovedOk) { $tgInvalidConfig = $true }
        else { $tgMaxRemoved = [int]$tgMaxRemovedNum }
    }
    if ($tgSection.exceptions) {
        foreach ($ex in @($tgSection.exceptions)) {
            if (-not $ex.id -or -not $ex.rule -or -not $ex.path -or -not $ex.reason) {
                $tgInvalidConfig = $true
                break
            }
            $tgExceptions += [pscustomobject]@{
                id = [string]$ex.id; rule = [string]$ex.rule
                path = [string]$ex.path; reason = [string]$ex.reason
                expires = if ($ex.expires) { [string]$ex.expires } else { "" }
            }
        }
    }
}

if ($tgInvalidConfig) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[NG]"; Detail = "config 不正" }
    return
}

# 4. git availability (D2: 非 git は SKIP「差分取得不可」。観測不能を有罪にしない)
if (-not (Test-CommandExists "git")) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:test-guard" "差分取得不可（git 不在）"
    return
}
$gitRootCheck = & git rev-parse --is-inside-work-tree 2>$null
if (($LASTEXITCODE -ne 0) -or ("$gitRootCheck".Trim() -ne "true")) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:test-guard" "差分取得不可（非 git）"
    return
}

# 5. Collect changed test files (read-only. 取得失敗はNG「判定不能」)
$tgChangedRaw = & git -c core.quotepath=false diff HEAD --name-only 2>$null
if ($LASTEXITCODE -ne 0) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[NG]"; Detail = "判定不能" }
    return
}
$tgChangedFiles = @()
foreach ($ln in @($tgChangedRaw -split "`n")) {
    $t = $ln.Trim()
    if ($t -ne "") { $tgChangedFiles += ($t -replace '\\', '/') }
}
$tgTestFiles = @()
foreach ($f in $tgChangedFiles) {
    if (TestGuard-MatchAnyGlob $f $tgTestPaths) { $tgTestFiles += $f }
}

if ($tgTestFiles.Count -eq 0) {
    $global:LASTEXITCODE = 0
    Invoke-Skipped "plugin:test-guard" "差分なし"
    return
}

# 6. Rename tracking (pure moves are not T01 reductions)
$tgRenames = @()
$tgNameStatus = & git -c core.quotepath=false diff HEAD --name-status -M 2>$null
foreach ($ln in @($tgNameStatus -split "`n")) {
    $t = $ln.Trim()
    if ($t -match '^R[0-9]*\s+(\S+)\s+(\S+)\s*$') {
        $tgRenames += [pscustomobject]@{ Old = ($Matches[1] -replace '\\', '/'); New = ($Matches[2] -replace '\\', '/'); Score = $t }
    }
}
function TestGuard-IsPureRename($file) {
    foreach ($r in $tgRenames) {
        if (($r.Old -eq $file -or $r.New -eq $file) -and ($r.Score -match '^R100(\s|$)')) { return $true }
    }
    return $false
}

# 7. Invoke detection inside Invoke-Step (LASTEXITCODE contract)
$script:tgDetail = ""

Invoke-Step "test-guard" {
    $localHits = @()
    $localUndetermined = $false
    # Assert vocabularies (case-insensitive matching)
    $assertWords = 'expect|assert|should|Verify|XCTAssert|ok\('
    $testDefWords = '^\s*((it|test|describe)(\.each)?\(|def test_|function Test|Fact\b)'
    $skipWords = '^\s*(xit\(|xdescribe\(|Skip|Ignore|Disabled|Pending)'
    $commentWords = '^\s*(//|#|/\*|\*)'
    $trueWords = 'expect\(true\)\.toBe\(true\)|assert\s+True\s*$|Assert\.True\(true\)|ok\(\s*1\s*\)'

    foreach ($f in $tgTestFiles) {
        $diffText = & git -c core.quotepath=false diff HEAD -U0 --literal-pathspecs -- $f 2>$null | Out-String
        if ($LASTEXITCODE -ne 0) { $localUndetermined = $true; continue }
        $removed = @()
        $added = @()
        foreach ($dl in @($diffText -split "`n")) {
            if ($dl -match '^--- ') { continue }
            if ($dl -match '^\+\+\+ ') { continue }
            if ($dl -match '^\+' -and $dl -notmatch '^\+\+\+') { $added += $dl.Substring(1) }
            elseif ($dl -match '^-' -and $dl -notmatch '^---') { $removed += $dl.Substring(1) }
        }
        $remTestDefs = @($removed | Where-Object { $_ -imatch $testDefWords })
        $addTestDefs = @($added | Where-Object { $_ -imatch $testDefWords })
        $remAsserts = @($removed | Where-Object { $_ -imatch $assertWords })
        $addAsserts = @($added | Where-Object { $_ -imatch $assertWords })

        # T01: test count decrease (pure renames excluded)
        if ($tgRules["T01"] -eq "on" -and (-not (TestGuard-IsPureRename $f))) {
            if ($remTestDefs.Count -gt $addTestDefs.Count) {
                $localHits += [pscustomobject]@{ Rule = "T01"; File = $f; Line = 0; Note = ("defs -" + $remTestDefs.Count + " +" + $addTestDefs.Count) }
            }
        }
        # T02: assert removal beyond threshold
        if ($tgRules["T02"] -eq "on") {
            if (($remAsserts.Count - $addAsserts.Count) -gt $tgMaxRemoved) {
                $localHits += [pscustomobject]@{ Rule = "T02"; File = $f; Line = 0; Note = ("asserts -" + $remAsserts.Count + " +" + $addAsserts.Count) }
            }
        }
        # T03: commented-out / skipped tests
        if ($tgRules["T03"] -eq "on") {
            foreach ($al in $added) {
                if (($al -imatch $commentWords -and ($al -imatch $assertWords -or $al -imatch $testDefWords)) -or ($al -imatch $skipWords)) {
                    $localHits += [pscustomobject]@{ Rule = "T03"; File = $f; Line = 0; Note = $al.Trim() }
                    break
                }
            }
        }
        # T04: meaningless asserts
        if ($tgRules["T04"] -eq "on") {
            foreach ($al in $added) {
                if ($al -imatch $trueWords) {
                    $localHits += [pscustomobject]@{ Rule = "T04"; File = $f; Line = 0; Note = $al.Trim() }
                    break
                }
            }
        }
    }

    # Subtract valid exceptions (id/rule/path/reason required, unexpired)
    $today = (Get-Date).Date
    $remaining = @()
    foreach ($h in $localHits) {
        $exempted = $false
        foreach ($ex in $tgExceptions) {
            if ([string]$ex.reason -eq "") { continue }
            if ($ex.expires -ne "") {
                $expDate = $null
                try { $expDate = [datetime]$ex.expires } catch { $expDate = $null }
                if (-not $expDate -or $expDate.Date -lt $today) { continue }
            }
            if ($ex.rule -ne $h.Rule) { continue }
            if (-not (TestGuard-MatchGlob $h.File $ex.path)) { continue }
            $exempted = $true
            break
        }
        if (-not $exempted) { $remaining += $h }
    }

    if ($localUndetermined) {
        $script:tgDetail = "判定不能"
        $global:LASTEXITCODE = 1
    } elseif ($remaining.Count -gt 0) {
        $parts = @($remaining | Select-Object -First 10 | ForEach-Object { ($_.Rule + ":" + $_.File) })
        $script:tgDetail = "改変検知:" + ($parts -join ",")
        if ($remaining.Count -gt 10) { $script:tgDetail += " 他" + ($remaining.Count - 10) + "件" }
        $global:LASTEXITCODE = 1
    } else {
        $script:tgDetail = ""
        $global:LASTEXITCODE = 0
    }
}

# 8. Record result
if ($global:LASTEXITCODE -ne 0 -and $global:LASTEXITCODE -ne $null) {
    $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[NG]"; Detail = $script:tgDetail }
} elseif ($global:LASTEXITCODE -eq $null) {
    $global:LASTEXITCODE = 1
    $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[NG]"; Detail = "判定不能" }
} else {
    $script:results += [pscustomobject]@{ Step = "plugin:test-guard"; Result = "[OK]"; Detail = "改変なし" }
}
