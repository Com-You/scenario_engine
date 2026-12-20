# KiloSandboxGates モジュール(kilo サンドボックスの機械的ゲート純関数)
# 利用者: library/skills/kilocode-cli/scripts/run-kilo-sandbox.ps1
# 注意: UTF-8 BOM 必須・PS5.1/pwsh7 両対応・副作用なし(git 呼び出し / kilo 起動はしない)
# design: docs/design/kilo-sandbox-gates.md (P2/P4/R2/R3/R6)
# チケット: docs/tasks/archive/kilo-sandbox-gates/001-gates-module-tdd.md

# ---------------------------------------------------------------
# 内部ヘルパー(export しない)
# ---------------------------------------------------------------

# パスを比較可能な形へ正規化する(\ -> /、先頭 ./ 除去)
function ConvertTo-KiloNormalizedPath {
    param([string]$Path)
    $n = ($Path -replace '\\', '/')
    $n = $n -replace '^\./', ''
    return $n.Trim()
}

# サンドボックス生成物(design: opencode.json・.agent-tmp/**。既存 .git/info/exclude と整合)なら $true
function Test-KiloSandboxArtifact {
    param([string]$NormalizedPath)
    if ($NormalizedPath -eq 'opencode.json') { return $true }
    if ($NormalizedPath -eq '.agent-tmp' -or $NormalizedPath -like '.agent-tmp/*') { return $true }
    return $false
}

# 新旧内容から JSON 健全性を判定する(新内容が JSON として解釈できなければ NG)
function Test-KiloJsonContent {
    param([string]$NewContent)
    try {
        $NewContent | ConvertFrom-Json -ErrorAction Stop | Out-Null
        return @{ Ok = $true; Reason = "" }
    }
    catch {
        return @{ Ok = $false; Reason = ("JsonParseError: " + $_.Exception.Message) }
    }
}

# ---------------------------------------------------------------
# P2: 指示文サニタイズ
# ---------------------------------------------------------------
function Test-InstructionSanitize {
    <#
    .SYNOPSIS
      kilo へ渡す指示文の引用符検出・サニタイズ結果・空白入りパス警告を返す
    .DESCRIPTION
      design P2: ネイティブ引数渡しで引用符が崩壊するため、
      - InstructionMode sanitize(既定)では引用符を除去した文を Sanitized で返す
      - 空白入りパス(C:\Program Files 等)はネイティブ引数崩壊の危険があるため警告フラグを立てる
    .PARAMETER Instruction
      検査する指示文
    .OUTPUTS
      @{ HasQuotes = [bool]; Sanitized = [string]; HasSpacedPath = [bool] }
    #>
    param(
        [Parameter(Mandatory=$true, Position=0)]
        [AllowEmptyString()]
        [string]$Instruction
    )

    # 引用符検出(" と ')
    $hasQuotes = $Instruction.IndexOfAny([char[]]@('"', "'")) -ge 0

    # サニタイズ: 引用符を単純に除去(自動除去モードの実装)
    $sanitized = $Instruction.Replace('"', '').Replace("'", "")

    # 空白入りパス警告: ドライブパス開始トークンが拡張子無し(=パス途中)で、
    # 直後トークンがパス断片(区切り文字や拡張子を含む)なら「空白で分断された1つのパス」とみなす
    # 注意: 直後トークンが区切り文字・拡張子を含まない場合（例: 日本語の直後）は警告されない（既知の限界）。
    #       ランナー側では警告表示のみに使用
    $hasSpacedPath = $false
    $tokens = @($sanitized -split '\s+' | Where-Object { $_ })
    for ($i = 0; $i -lt $tokens.Count - 1; $i++) {
        $tok = $tokens[$i]
        if ($tok -match '^[A-Za-z]:[\\/]') {
            # トークン自体が拡張子付きで完成していれば空白入りパスではない
            if ($tok -match '\.[A-Za-z0-9]{1,6}$') { continue }
            $next = $tokens[$i + 1]
            if ($next -match '[\\/]' -or $next -match '\.[A-Za-z0-9]{1,6}$') {
                $hasSpacedPath = $true
                break
            }
        }
    }

    return @{ HasQuotes = [bool]$hasQuotes; Sanitized = $sanitized; HasSpacedPath = [bool]$hasSpacedPath }
}

# ---------------------------------------------------------------
# P4: チケット frontmatter から作業境界を取得
# ---------------------------------------------------------------
function Get-TicketBoundary {
    <#
    .SYNOPSIS
      チケット frontmatter の touches: / do_not_touch: を解析して境界リストを返す
    .DESCRIPTION
      design P4: -TicketFile 指定時の作業境界。frontmatter 無し・キー無しは空配列
      (ランナー側で「境界チェック SKIP」と判断する)。リスト形式 / インライン形式の両対応。
    .PARAMETER TicketContent
      チケットファイルの全文
    .OUTPUTS
      @{ Touches = [string[]]; DoNotTouch = [string[]] }
    #>
    param(
        [Parameter(Mandatory=$false, Position=0)]
        [AllowEmptyString()]
        [string]$TicketContent
    )

    $result = @{ Touches = @(); DoNotTouch = @() }
    # pwsh7(.NET Core) では Trim() が U+FEFF を除去しないため、BOM 付き文字列の frontmatter 検出漏れ（ゲート素通し）を防ぐ
    $TicketContent = $TicketContent.TrimStart([char]0xFEFF)
    if (-not $TicketContent) { return $result }

    # frontmatter 抽出: 先頭行が --- で、次の --- で閉じる
    $lines = @($TicketContent -split "`r?`n")
    if ($lines.Count -lt 2 -or $lines[0].Trim() -ne '---') { return $result }

    $end = -1
    for ($i = 1; $i -lt $lines.Count; $i++) {
        if ($lines[$i].Trim() -eq '---') { $end = $i; break }
    }
    if ($end -lt 0) { return $result }  # 閉じ --- 無しは frontmatter として扱わない

    $current = $null  # 'touches' / 'do_not_touch' / $null(境界と無関係なキー)
    for ($i = 1; $i -lt $end; $i++) {
        $line = $lines[$i]
        if ($line -match '^([A-Za-z0-9_-]+)\s*:\s*(.*)$') {
            $key = $Matches[1]
            $rest = $Matches[2].Trim()
            if ($key -eq 'touches' -or $key -eq 'do_not_touch') {
                $current = $key
                if ($rest) {
                    $items = @()
                    if ($rest.StartsWith('[') -and $rest.EndsWith(']')) {
                        # インラインリスト: [a, b]
                        $items = @($rest.Trim('[', ']').Split(',') | ForEach-Object { $_.Trim() } | Where-Object { $_ })
                    }
                    else {
                        # スカラーインライン: touches: docs/a.md
                        $items = @($rest)
                    }
                    $target = if ($key -eq 'touches') { 'Touches' } else { 'DoNotTouch' }
                    $result[$target] = @($result[$target]) + $items
                }
                continue
            }
            $current = $null
        }
        elseif ($current -and $line -match '^\s+-\s*(.+)$') {
            $item = $Matches[1].Trim()
            $target = if ($current -eq 'touches') { 'Touches' } else { 'DoNotTouch' }
            # PS5.1 罠: パイプ/連結結果の単一要素は配列でラップして保持する
            $result[$target] = @($result[$target]) + @($item)
        }
    }

    return $result
}

# ---------------------------------------------------------------
# R2: 変更集合 x 境界チェック
# ---------------------------------------------------------------
function Test-ChangedFileBoundary {
    <#
    .SYNOPSIS
      変更ファイル集合がチケットの作業境界内に収まっているかを判定する
    .DESCRIPTION
      design R2: 変更集合 ⊆ touches(新規ファイル可・サンドボックス生成物除く)
      かつ 変更集合 ∩ do_not_touch = 空。
      - サンドボックス生成物(opencode.json・.agent-tmp/**)は境界判定対象外
      - touches が空配列のとき ⊆ 判定は SKIP(新規ファイル可)。ただし do_not_touch は常に効く
    .PARAMETER ChangedFiles
      変更されたファイルパスの配列(git status --porcelain 出力など)
    .PARAMETER Touches
      チケット frontmatter の touches
    .PARAMETER DoNotTouch
      チケット frontmatter の do_not_touch
    .OUTPUTS
      @{ Ok = [bool]; Violations = [string[]] }
    #>
    param(
        [Parameter(Mandatory=$true, Position=0)]
        [AllowEmptyCollection()]
        [string[]]$ChangedFiles,

        [Parameter(Mandatory=$false)]
        [AllowEmptyCollection()]
        [string[]]$Touches = @(),

        [Parameter(Mandatory=$false)]
        [AllowEmptyCollection()]
        [string[]]$DoNotTouch = @()
    )

    $violations = @()

    $touchSet = @{}
    foreach ($t in $Touches) { if ($t) { $touchSet[(ConvertTo-KiloNormalizedPath -Path $t)] = $true } }
    $dntSet = @{}
    foreach ($d in $DoNotTouch) { if ($d) { $dntSet[(ConvertTo-KiloNormalizedPath -Path $d)] = $true } }

    $checked = @()
    foreach ($f in $ChangedFiles) {
        if (-not $f) { continue }
        $n = ConvertTo-KiloNormalizedPath -Path $f
        if (Test-KiloSandboxArtifact -NormalizedPath $n) { continue }  # 生成物は対象外
        # PS5.1 罠: 単一要素でも配列として保持する
        $checked = @($checked) + @($n)
    }

    foreach ($n in $checked) {
        if ($dntSet.ContainsKey($n)) {
            # do_not_touch は touches 内であっても最優先で違反
            $violations = @($violations) + @($n)
        }
        elseif ($touchSet.Count -gt 0 -and -not $touchSet.ContainsKey($n)) {
            $violations = @($violations) + @($n)
        }
        # touches が空配列のときは ⊆ 判定を SKIP(design: 新規ファイル可)
    }

    return @{ Ok = (@($violations).Count -eq 0); Violations = @($violations) }
}

# ---------------------------------------------------------------
# R3: エンコーディング健全性ゲート
# ---------------------------------------------------------------
function Test-FileEncodingSanity {
    <#
    .SYNOPSIS
      変更ファイルのエンコーディング健全性を検査する
    .DESCRIPTION
      design R3: 日本語崩壊・JSON 破損の再発防止。
      - 全ファイル: U+FFFD(replacement char)があれば NG
      - .ps1: BOM 必須 + PowerShell Parser による構文エラー 0
      - .json: ConvertFrom-Json 成功
      - 拡張子が .json 以外でも、旧内容(HEAD)が有効 JSON だったファイルが
        新状態で parse 失敗 → NG(structure.json 破損の再発防止)
    .PARAMETER Path
      検査するファイルのパス
    .PARAMETER OldContent
      HEAD 時点の内容(文字列)。JSON だったファイルの破損検出に使う
    .OUTPUTS
      @{ Ok = [bool]; Reason = [string] }
    #>
    param(
        [Parameter(Mandatory=$true, Position=0)]
        [string]$Path,

        [Parameter(Mandatory=$false, Position=1)]
        [AllowEmptyString()]
        [string]$OldContent = ""
    )

    if (-not (Test-Path -LiteralPath $Path)) {
        return @{ Ok = $false; Reason = "FileNotFound" }
    }

    # BOM は生バイトで判定(ReadAllText は BOM 有無を自動吸収してしまうため)
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    $hasBom = ($bytes.Length -ge 3) -and ($bytes[0] -eq 0xEF) -and ($bytes[1] -eq 0xBB) -and ($bytes[2] -eq 0xBF)
    $content = [System.IO.File]::ReadAllText($Path)
    $ext = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()

    # 全ファイル共通: U+FFFD は文字化けの証拠 → NG
    if ($content.Contains([string][char]0xFFFD)) {
        return @{ Ok = $false; Reason = "U+FFFD detected" }
    }

    if ($ext -eq ".ps1") {
        if (-not $hasBom) {
            return @{ Ok = $false; Reason = "NoBom" }
        }
        $tokens = $null
        $parseErrors = $null
        [System.Management.Automation.Language.Parser]::ParseFile($Path, [ref]$tokens, [ref]$parseErrors) | Out-Null
        $errorList = @($parseErrors)
        if ($errorList.Count -gt 0) {
            return @{ Ok = $false; Reason = ("ParseError: " + $errorList[0].Message) }
        }
        return @{ Ok = $true; Reason = "" }
    }

    if ($ext -eq ".json") {
        return Test-KiloJsonContent -NewContent $content
    }

    # HEAD で JSON だったファイル(拡張子不問)が新状態で壊れたら reject
    if ($OldContent) {
        $oldWasJson = $true
        try { $OldContent | ConvertFrom-Json -ErrorAction Stop | Out-Null } catch { $oldWasJson = $false }
        if ($oldWasJson) {
            return Test-KiloJsonContent -NewContent $content
        }
    }

    return @{ Ok = $true; Reason = "" }
}

# ---------------------------------------------------------------
# R6: 構造化サマリー(1行 JSON)
# ---------------------------------------------------------------
function Get-SandboxSummary {
    <#
    .SYNOPSIS
      kilo 実行結果の1行 JSON サマリーを構築する
    .DESCRIPTION
      design R6: オーケストレータが機械判定できるよう、末尾に1行 JSON を出す。
      ConvertTo-Json -Compress で改行を含まない単一行を返す。
      既存4キーを保持したまま追加フィールドを受け付ける(後方互換)。
    .PARAMETER Model
      使用したモデル名
    .PARAMETER ChangedFiles
      互換用の変更ファイル一覧(常に effective/canonical 集合)
    .PARAMETER GateResults
      ゲート判定結果(例: "P2:OK", "R2:NG")
    .PARAMETER ExitReason
      終了理由(例: "completed", "boundary-violation")
    .OUTPUTS
      [string] 1行 JSON
    #>
    param(
        [Parameter(Mandatory=$true, Position=0)]
        [string]$Model,

        [Parameter(Mandatory=$false)]
        [AllowEmptyCollection()]
        [string[]]$ChangedFiles = @(),

        [Parameter(Mandatory=$false)]
        [AllowEmptyCollection()]
        [string[]]$GateResults = @(),

        [Parameter(Mandatory=$false)]
        [string]$ExitReason = "",

        [Parameter(Mandatory=$false)]
        [int]$ExitCode = -1,

        [Parameter(Mandatory=$false)]
        [AllowEmptyCollection()]
        [string[]]$RawChangedFiles = @(),

        [Parameter(Mandatory=$false)]
        [AllowEmptyCollection()]
        [string[]]$EffectiveChangedFiles = @(),

        [Parameter(Mandatory=$false)]
        [string]$Branch = "",

        [Parameter(Mandatory=$false)]
        [string]$BaseBranch = "",

        [Parameter(Mandatory=$false)]
        [string]$WorktreePath = "",

        [Parameter(Mandatory=$false)]
        [string]$LogPath = "",

        [Parameter(Mandatory=$false)]
        [string]$LogBackupPath = "",

        [Parameter(Mandatory=$false)]
        [bool]$TimedOut = $false,

        [Parameter(Mandatory=$false)]
        [string]$Observation = "",

        [Parameter(Mandatory=$false)]
        $Verify = $null,

        [Parameter(Mandatory=$false)]
        $PostVerify = $null,

        [Parameter(Mandatory=$false)]
        $Snapshot = $null,

        [Parameter(Mandatory=$false)]
        $Merge = $null,

        [Parameter(Mandatory=$false)]
        $Retained = $null
    )

    $summary = [ordered]@{
        model = $Model
        changedFiles = @($ChangedFiles)
        gateResults = @($GateResults)
        exitReason = $ExitReason
    }

    if ($PSBoundParameters.ContainsKey('ExitCode') -and $ExitCode -ge 0) {
        $summary['exitCode'] = $ExitCode
    }
    if ($PSBoundParameters.ContainsKey('RawChangedFiles')) {
        $summary['rawChangedFiles'] = @($RawChangedFiles)
    }
    if ($PSBoundParameters.ContainsKey('EffectiveChangedFiles')) {
        $summary['effectiveChangedFiles'] = @($EffectiveChangedFiles)
    }
    if ($Branch) { $summary['branch'] = $Branch }
    if ($BaseBranch) { $summary['baseBranch'] = $BaseBranch }
    if ($WorktreePath) { $summary['worktreePath'] = $WorktreePath }
    if ($LogPath) { $summary['logPath'] = $LogPath }
    if ($LogBackupPath) { $summary['logBackupPath'] = $LogBackupPath }
    if ($PSBoundParameters.ContainsKey('TimedOut')) {
        $summary['timedOut'] = [bool]$TimedOut
    }
    if ($Observation) { $summary['observation'] = $Observation }
    if ($null -ne $Verify) { $summary['verify'] = $Verify }
    if ($null -ne $PostVerify) { $summary['postVerify'] = $PostVerify }
    if ($null -ne $Snapshot) { $summary['snapshot'] = $Snapshot }
    if ($null -ne $Merge) { $summary['merge'] = $Merge }
    if ($null -ne $Retained) { $summary['retained'] = $Retained }

    return ($summary | ConvertTo-Json -Compress -Depth 8)
}

Export-ModuleMember -Function Test-InstructionSanitize, Get-TicketBoundary, Test-ChangedFileBoundary, Test-FileEncodingSanity, Get-SandboxSummary
