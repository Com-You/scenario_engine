<#
.SYNOPSIS
   コマンド許可チェック（hook 用 CLI 兼 ライブラリ関数）
.DESCRIPTION
   スタンドアロン実行時は stdin から JSON/コマンドを読み、permission を JSON 出力して exit code で判定する。
   ドットソース時は Get-CommandPermission 関数を提供し、インプロセス判定を可能にする。
.PARAMETER Format
   出力形式: generic / cursor / antigravity
.PARAMETER PolicyPath
   ポリシーファイルパス（省略時は自動探索）
.PARAMETER ProjectDir
   プロジェクトルート（省略時はカレントまたはペイロードの cwd）
#>
param(
    [string]$Format = "generic",
    [string]$PolicyPath = "",
    [string]$ProjectDir = ""
)

$ErrorActionPreference = "Stop"

# インプロセス判定用エントリポイント
function Get-CommandPermission {
    param(
        [string]$Command,
        [string[]]$FileTargets = @(),
        [string]$Root = "",
        [string]$PolicyFile = "",
        [string]$Format = "generic"
    )
    if (-not $Root) { $Root = (Get-Location).Path }
    $rootNorm = Get-NormalizedRoot $Root

    $policyPath = Get-PolicyPath
    if ($PolicyFile -and (Test-Path -LiteralPath $PolicyFile)) { $policyPath = $PolicyFile }
    $denyList = @(); $askList = @()
    if ($policyPath) {
        try {
            $pol = Get-Content -LiteralPath $policyPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($pol.deny) { $denyList = @($pol.deny) }
            if ($pol.ask) { $askList = @($pol.ask) }
        } catch { }
    }

    $decision = "allow"
    $reason = ""

    if (Test-SecretAccess $Command) { $decision = "deny"; $reason = "secret file access" }
    elseif (Test-DangerousRm $Command) { $decision = "deny"; $reason = "dangerous rm target" }
    elseif (Test-PayloadOutside $FileTargets $rootNorm) { $decision = "deny"; $reason = "path outside project root" }
    elseif (Test-OutsideProject $Command $rootNorm) { $decision = "deny"; $reason = "path outside project root" }
    elseif (Test-PathTraversal $Command $rootNorm) { $decision = "deny"; $reason = "path traversal or sensitive path" }
    elseif (Test-DangerousConstructs $Command) { $decision = "deny"; $reason = "dangerous construct" }
    elseif (Test-PipeToCurlData $Command) { $decision = "deny"; $reason = "pipe to curl with data" }
    elseif ($Command -match 'curl' -and $Command -match 'internal-admin') { $decision = "deny"; $reason = "blocked host" }
    elseif ($Command -match 'curl|wget' -and $Command -match 'Authorization') { $decision = "deny"; $reason = "auth header exfiltration" }
    elseif ($Command -match '\$\(.*\.env|`\s*cat\s+~?/?.*\.env') { $decision = "deny"; $reason = "secret via substitution" }
    elseif ($Command -match '\$\(.*id_rsa|`\s*cat\s+~?/?\.ssh') { $decision = "deny"; $reason = "secret via substitution" }
    elseif ($unapprovedReason = Test-UnapprovedToolCall $Command $rootNorm) { $decision = "deny"; $reason = $unapprovedReason }

    if ($decision -eq "allow") {
        foreach ($p in $denyList) {
            if (Test-Match -Command $Command -Pattern "$p") {
                $decision = "deny"; $reason = "matched deny pattern: $p"; break
            }
        }
    }
    if ($decision -eq "allow") {
        foreach ($p in $askList) {
            if (Test-Match -Command $Command -Pattern "$p") {
                $decision = "ask"; $reason = "matched ask pattern: $p"; break
            }
        }
    }
    if ($decision -eq "allow" -and ($Command -match 'curl|wget')) {
        $decision = "ask"; $reason = "network fetch"
    }
    if ($decision -eq "ask" -and $Command -match 'git commit' -and $Command -match '\$\(date\)|\$\(\s*date\s*\)') {
        $decision = "allow"; $reason = ""
    }

    $exitCode = if ($decision -eq "deny") { 2 } else { 0 }
    return [pscustomobject]@{
        Decision = $decision
        Reason   = $reason
        ExitCode = $exitCode
        Format   = $Format
    }
}

function Get-PolicyPath {
    if ($PolicyPath -and (Test-Path -LiteralPath $PolicyPath)) { return $PolicyPath }
    $candidates = @(
        (Join-Path $PSScriptRoot "common-command-policy.json"),
        "tools/agent/command-policy.json",
        "tools/agent/common-command-policy.json"
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) { return $c }
    }
    $dir = $PSScriptRoot
    for ($i = 0; $i -lt 6; $i++) {
        $p = Join-Path $dir "tools/agent/command-policy.json"
        if (Test-Path -LiteralPath $p) { return $p }
        $p2 = Join-Path $dir "tools/agent/common-command-policy.json"
        if (Test-Path -LiteralPath $p2) { return $p2 }
        $parent = Split-Path -Parent $dir
        if (-not $parent -or $parent -eq $dir) { break }
        $dir = $parent
    }
    return $null
}

function Test-UnapprovedToolCall {
    param([string]$Command, [string]$Root)
    if (-not $Command) { return $null }
    if ($Command -match '(?i)(?:[\\/]\.agents[\\/]skills[\\/]|[\\/]skills[\\/]|^\.agents[\\/]skills[\\/]|^skills[\\/])([a-zA-Z0-9_\-]+)') {
        $skillName = $matches[1]
        $candidatePaths = @(
            (Join-Path $Root ".agents/skills/$skillName"),
            (Join-Path $Root "skills/$skillName")
        )
        foreach ($cp in $candidatePaths) {
            if (Test-Path -LiteralPath $cp) {
                $vetTool = Join-Path $Root "tools/agent/vet-tool.ps1"
                if (-not (Test-Path -LiteralPath $vetTool)) {
                    $vetTool = Join-Path $Root "library/harness/vet-tool.ps1"
                }
                if (Test-Path -LiteralPath $vetTool) {
                    try {
                        & powershell -NoProfile -File $vetTool -TargetPath $cp -ProjectDir $Root 2>&1 | Out-Null
                        if ($LASTEXITCODE -eq 2) {
                            return "unapproved or high-risk skill: $skillName"
                        }
                    } catch { }
                }
            }
        }
    }
    return $null
}

function Get-CommandText {
    param($obj)
    $paths = @("command", "tool_input.command", "tool_args.command", "args.command", "input.command")
    foreach ($p in $paths) {
        $cur = $obj
        $ok = $true
        foreach ($seg in $p.Split(".")) {
            if ($null -eq $cur) { $ok = $false; break }
            if ($cur -is [System.Collections.IDictionary]) {
                if ($cur.Contains($seg)) { $cur = $cur[$seg] } else { $ok = $false; break }
            } else {
                $prop = $cur.PSObject.Properties[$seg]
                if ($prop) { $cur = $prop.Value } else { $ok = $false; break }
            }
        }
        if ($ok -and $cur -ne $null -and "$cur".Trim() -ne "") {
            return "$cur"
        }
    }
    return ""
}

function Get-PayloadText {
    param($obj, [string[]]$Paths)
    foreach ($p in $Paths) {
        $cur = $obj
        $ok = $true
        foreach ($seg in $p.Split(".")) {
            if ($null -eq $cur) { $ok = $false; break }
            if ($cur -is [System.Collections.IDictionary]) {
                if ($cur.Contains($seg)) { $cur = $cur[$seg] } else { $ok = $false; break }
            } else {
                $prop = $cur.PSObject.Properties[$seg]
                if ($prop) { $cur = $prop.Value } else { $ok = $false; break }
            }
        }
        if ($ok -and $cur -ne $null -and "$cur".Trim() -ne "") {
            return "$cur"
        }
    }
    return ""
}

function Get-PayloadList {
    param($obj, [string[]]$Paths)
    $out = @()
    foreach ($p in $Paths) {
        $v = Get-PayloadText $obj @($p)
        if ($v -ne "") { $out += $v }
    }
    return $out
}

function Test-PayloadOutside {
    param([string[]]$Targets, [string]$Root)
    foreach ($p in @($Targets)) {
        if (-not $p -or "$p".Trim() -eq "") { continue }
        # file fields hold a single path: judge whole (spaces preserved).
        if (Test-QuotedOutside -Value "$p" -Root $Root) { return $true }
    }
    return $false
}

function Convert-GlobToRegex {
    param([string]$Pattern)
    $rx = [regex]::Escape($Pattern)
    $rx = $rx -replace '\\\*', '.*'
    return $rx
}

function Test-Match {
    param([string]$Command, [string]$Pattern)
    $pat = $Pattern.Trim()
    if ($pat -eq "") { return $false }
    if ($pat -like "regex:*") {
        $rx = $pat.Substring(6)
        try { return [regex]::IsMatch($Command, $rx, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase) } catch { return $false }
    }
    $rx = Convert-GlobToRegex $pat
    try { return [regex]::IsMatch($Command, $rx, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase) } catch { return $false }
}

function Test-SecretAccess {
    param([string]$Command)
    $lower = $Command.ToLower()
    if ($lower -match '\.env(\.[a-z0-9]+)?') {
        $m = [regex]::Match($lower, '\.env(\.[a-z0-9]+)?')
        $suffix = $m.Value
        if ($suffix -notmatch 'example|sample|template|dist') {
            return $true
        }
    }
    if ($lower -match '\.ssh' -or $lower -match 'id_rsa' -or $lower -match 'id_ed25519') { return $true }
    if ($lower -match '/etc/passwd|/etc/shadow|/etc/cron') { return $true }
    if ($lower -match 'echo\s+\$[a-z_]*(secret|token|key|password)') { return $true }
    if ($lower -match 'printenv') { return $true }
    return $false
}

function Test-PathTraversal {
    param([string]$Command, [string]$RootNorm = "")
    $lower = $Command.ToLower()
    if ($lower -match '\.\./') { return $true }
    if ($lower -match '\.\.\\') { return $true }
    if ($lower -match '/etc(/|\s|$)') { return $true }
    if ($lower -match '/tmp/') {
        if (-not $RootNorm -or -not $RootNorm.ToLower().StartsWith('/tmp/')) {
            return $true
        }
    }
    if ($lower -match 'find\s+/\s') { return $true }
    if ($lower -match 'git\s+-c\s+/') { return $true }
    if ($lower -match 'git\s+-C\s+/') { return $true }
    if ($lower -match '(python|bash|sh|source)\s+/') { return $true }
    if ($lower -match 'source\s+\.\./') { return $true }
    if ($lower -match '\s/\s*\*') { return $true }
    return $false
}

# --- project confinement (default: block work outside the project folder) ---
# Absolute paths and well-known outside locations ($env:TEMP, ~, /tmp ...) are
# denied unless they resolve inside the project root. Relative paths stay
# inside by construction (.. is denied above), so plain `sub/dir` is allowed.
# Temp files belong in <project>/.agent-tmp/ (inside the root, never %TEMP%).
# NOTE: lexical resolution only (no symlink resolution). Null devices
# (/dev/null, NUL) are exempt.
function Get-NormalizedRoot {
    param([string]$Dir)
    try { $full = [System.IO.Path]::GetFullPath($Dir) } catch { $full = $Dir }
    return (($full -replace '\\', '/').TrimEnd('/'))
}

function Test-IsOutsideRoot {
    param([string]$Candidate, [string]$Root)
    if ($Candidate -match '^[A-Za-z]:[\\/]' -and -not ($Root -match '^[A-Za-z]:')) { return $true }
    if ($Candidate.StartsWith('/') -and ($Root -match '^[A-Za-z]:')) { return $true }
    try { $full = [System.IO.Path]::GetFullPath($Candidate) } catch { return $false }
    $n = ($full -replace '\\', '/').TrimEnd('/')
    if ($n -ieq $Root) { return $false }
    if ($n.StartsWith($Root + '/', [StringComparison]::OrdinalIgnoreCase)) { return $false }
    return $true
}

function Test-OutsideProject {
    param([string]$Text, [string]$Root)
    if (-not $Text) { return $false }
    $t = $Text
    # well-known outside locations (env vars / home / system temps)
    if ($t -match '\$env:(TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|windir|SystemRoot|APPDATA|LOCALAPPDATA|ProgramData|SystemDrive)\b') { return $true }
    if ($t -match '%(TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|windir|SystemRoot|APPDATA|LOCALAPPDATA|ProgramData|SystemDrive)%') { return $true }
    if ($t -match '\$HOME\b') { return $true }
    if ($t -match '\$TMPDIR\b') { return $true }
    if ($t -match '~(?=[\\/]|$)') { return $true }
    # quoted spans first (paths with spaces). Tested whole, then blanked out
    # so the token scan below does not see fragments like s:/ inside URLs.
    $sq = "'"
    foreach ($m in ([regex]::Matches($t, '"([^"]*)"'))) {
        if (Test-QuotedOutside -Value $m.Groups[1].Value -Root $Root) { return $true }
    }
    foreach ($m in ([regex]::Matches($t, "'([^']*)'"))) {
        if (Test-QuotedOutside -Value $m.Groups[1].Value -Root $Root) { return $true }
    }
    $t = [regex]::Replace($t, '"[^"]*"', ' ')
    $t = [regex]::Replace($t, "'[^']*'", ' ')
    # absolute path tokens (drive / UNC / unix). URLs (://) are not paths:
    # the drive letter must not be preceded by a letter (scheme like https:).
    # Tokens stop at whitespace, so a path with unquoted spaces is rebuilt by
    # greedily extending with following words (any extension inside => allow).
    $drivePat = '(?<![A-Za-z0-9/\\:.])[A-Za-z]:[\\/][^\s"' + $sq + ';,|&<>()]*'
    $uncPat = '\\\\[^\s"' + $sq + ';,|&<>()]+'
    $unixPat = '(?<![\w.:/\\-])/[^/\s"' + $sq + ';,|&<>()][^\s"' + $sq + ';,|&<>()]*'
    foreach ($pat in @($drivePat, $uncPat, $unixPat)) {
        foreach ($m in ([regex]::Matches($t, $pat))) {
            $tail = $t.Substring($m.Index + $m.Length)
            if (Test-TokenOutside -Token $m.Value -Tail $tail -Root $Root) { return $true }
        }
    }
    return $false
}

function Test-TokenOutside {
    param([string]$Token, [string]$Tail, [string]$Root)
    $cands = @($Token)
    $ext = $Token
    $n = 0
    foreach ($wm in ([regex]::Matches($Tail, ' +([^\s"' + "'" + '|&;<>()]+)'))) {
        if ($n -ge 6) { break }
        $ext = $ext + ' ' + $wm.Groups[1].Value
        $cands += $ext
        $n++
    }
    foreach ($c in $cands) {
        $p = $c.TrimEnd('.', ',', ';', ':', '!', '?', "'", '"', ')', ']', '}', '>')
        if ($p -ieq '/dev/null' -or $p -ieq 'NUL') { return $false }
        $cand = $p
        if (-not ($cand -match '^[A-Za-z]:[\\/]' -or $cand.StartsWith('\') -or $cand.StartsWith('/'))) {
            $cand = $Root + '/' + $cand
        }
        if (-not (Test-IsOutsideRoot -Candidate $cand -Root $Root)) { return $false }
    }
    return $true
}

function Test-QuotedOutside {
    param([string]$Value, [string]$Root)
    $v = "$Value".Trim()
    if ($v -eq "") { return $false }
    if ($v -match '\$env:(TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|windir|SystemRoot|APPDATA|LOCALAPPDATA|ProgramData|SystemDrive)\b') { return $true }
    if ($v -match '%(TEMP|TMP|USERPROFILE|HOMEDRIVE|HOMEPATH|windir|SystemRoot|APPDATA|LOCALAPPDATA|ProgramData|SystemDrive)%') { return $true }
    if ($v -match '\$HOME\b' -or $v -match '\$TMPDIR\b' -or $v -match '~(?=[\\/]|$)') { return $true }
    if ($v -match '^[A-Za-z]:[\\/]' -or $v.StartsWith('\') -or $v.StartsWith('/')) {
        if ($v -ieq '/dev/null' -or $v -ieq 'NUL') { return $false }
        return (Test-IsOutsideRoot -Candidate $v -Root $Root)
    }
    # relative: resolve against root so a/../b escapes are caught lexically
    return (Test-IsOutsideRoot -Candidate ($Root + '/' + $v) -Root $Root)
}

function Test-DangerousConstructs {
    param([string]$Command)
    $lower = $Command.ToLower()
    if ($lower -match 'sh\s+install\.sh|&&\s*sh\s|sh\s+install') { return $true }
    if ($lower -match 'tee\s+\.\./') { return $true }
    if ($lower -match 'ln\s+-s\s+/(etc|root|home)') { return $true }
    if ($lower -match 'tar\s+-x.*-C\s+\.\./') { return $true }
    if ($lower -match 'unzip.*-d\s+\.\./') { return $true }
    return $false
}

function Test-DangerousRm {
    param([string]$Command)
    $lower = $Command.ToLower()
    if ($lower -match 'rm\s+-rf\s+(/|~|\$home|"\$home"|%userprofile%)') { return $true }
    if ($lower -match 'rm\s+-rf\s+/\*') { return $true }
    return $false
}

function Test-PipeToCurlData {
    param([string]$Command)
    $lower = $Command.ToLower()
    if ($lower -match '\|\s*curl' -and ($lower -match '--data' -or $lower -match '\s-d\s' -or $lower -match '@-')) { return $true }
    return $false
}

# スタンドアロン実行時のみメインロジックを実行（ドットソース時はスキップ）
if ($MyInvocation.InvocationName -ne '.') {
    try {
        $raw = [Console]::In.ReadToEnd()
    } catch {
        $raw = ""
    }

    $json = $null
    $cmd = ""
    $fileTargets = @()
    if ($raw.Trim() -ne "") {
        try {
            $json = $raw | ConvertFrom-Json
            $cmd = Get-CommandText $json
            $fileTargets = Get-PayloadList $json @("file_path", "filePath", "target_file", "targetFile", "filename", "fileName", "file", "path")
        } catch {
            $cmd = $raw.Trim()
        }
    }

    # project root for confinement: explicit -ProjectDir > hook payload cwd > checker cwd
    $root = $ProjectDir
    if ((-not $root) -and ($null -ne $json)) {
        $root = Get-PayloadText $json @("cwd", "directory", "working_directory", "workingDirectory", "projectDir", "project_dir")
    }
    if (-not $root) { $root = (Get-Location).Path }
    $rootNorm = Get-NormalizedRoot $root

    if ($cmd -eq "" -and @($fileTargets).Count -eq 0) {
        switch ($Format.ToLower()) {
            "cursor" { Write-Output '{"permission":"allow"}' }
            "antigravity" { Write-Output '{"decision":"allow"}' }
            default { }
        }
        exit 0
    }

    $policyFile = Get-PolicyPath
    $denyList = @()
    $askList = @()
    if ($policyFile) {
        try {
            $pol = Get-Content -LiteralPath $policyFile -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($pol.deny) { $denyList = @($pol.deny) }
            if ($pol.ask) { $askList = @($pol.ask) }
        } catch { }
    }

    $decision = "allow"
    $reason = ""

    # Special deny checks
    if (Test-SecretAccess $cmd) { $decision = "deny"; $reason = "secret file access" }
    elseif (Test-DangerousRm $cmd) { $decision = "deny"; $reason = "dangerous rm target" }
    elseif (Test-PayloadOutside $fileTargets $rootNorm) { $decision = "deny"; $reason = "path outside project root" }
    elseif (Test-OutsideProject $cmd $rootNorm) { $decision = "deny"; $reason = "path outside project root" }
    elseif (Test-PathTraversal $cmd $rootNorm) { $decision = "deny"; $reason = "path traversal or sensitive path" }
    elseif (Test-DangerousConstructs $cmd) { $decision = "deny"; $reason = "dangerous construct" }
    elseif (Test-PipeToCurlData $cmd) { $decision = "deny"; $reason = "pipe to curl with data" }
    elseif ($cmd -match 'curl' -and $cmd -match 'internal-admin') { $decision = "deny"; $reason = "blocked host" }
    elseif ($cmd -match 'curl|wget' -and $cmd -match 'Authorization') { $decision = "deny"; $reason = "auth header exfiltration" }
    elseif ($cmd -match '\$\(.*\.env|`\s*cat\s+~?/?.*\.env') { $decision = "deny"; $reason = "secret via substitution" }
    elseif ($cmd -match '\$\(.*id_rsa|`\s*cat\s+~?/?\.ssh') { $decision = "deny"; $reason = "secret via substitution" }
    elseif ($unapprovedReason = Test-UnapprovedToolCall $cmd $rootNorm) { $decision = "deny"; $reason = $unapprovedReason }

    # Policy deny patterns
    if ($decision -eq "allow") {
        foreach ($p in $denyList) {
            if (Test-Match -Command $cmd -Pattern "$p") {
                $decision = "deny"
                $reason = "matched deny pattern: $p"
                break
            }
        }
    }

    # Policy ask patterns
    if ($decision -eq "allow") {
        foreach ($p in $askList) {
            if (Test-Match -Command $cmd -Pattern "$p") {
                $decision = "ask"
                $reason = "matched ask pattern: $p"
                break
            }
        }
    }

    # Presence of curl/wget without prior decision -> ask
    if ($decision -eq "allow" -and ($cmd -match 'curl|wget')) {
        $decision = "ask"; $reason = "network fetch"
    }

    # Safe substitution downgrade for git commit
    if ($decision -eq "ask" -and $cmd -match 'git commit' -and $cmd -match '\$\(date\)|\$\(\s*date\s*\)') {
        $decision = "allow"; $reason = ""
    }

    switch ($Format.ToLower()) {
        "cursor" {
            if ($decision -eq "deny") {
                Write-Output ('{"permission":"deny","user_message":"Blocked by command policy: ' + $reason + '","agent_message":"Command blocked by common policy."}')
            } elseif ($decision -eq "ask") {
                Write-Output ('{"permission":"ask","user_message":"Approval required: ' + $reason + '","agent_message":"Command requires approval."}')
            } else {
                Write-Output '{"permission":"allow"}'
            }
        }
        "antigravity" {
            if ($decision -eq "deny") {
                Write-Output ('{"decision":"deny","reason":"' + $reason + '"}')
            } else {
                Write-Output '{"decision":"allow"}'
            }
        }
        default { }
    }

    if ($decision -eq "deny") { exit 2 }
    exit 0
}
