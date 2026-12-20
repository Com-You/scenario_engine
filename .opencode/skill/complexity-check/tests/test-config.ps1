<#
.SYNOPSIS
  test-config.ps1 - Config.psm1 の単体テスト（読込・マージ・検証・overrides・CLI 上書き）。
.DESCRIPTION
  Pester 非依存の自前アサート。全 PASS で exit 0、1 件でも FAIL で exit 1。
  PowerShell 5.1 対応。作業領域は一時ディレクトリに作り、終了時に削除する。
#>
$ErrorActionPreference = "Stop"

$script:cases = 0
$script:fail = 0

function Assert-Eq($name, $got, $want) {
    $script:cases++
    if ("$got" -ceq "$want") { "PASS: $name" }
    else { $script:fail++; "FAIL: $name (got=[$got] want=[$want])" }
}

function Assert-True($name, $condition, $detail) {
    $script:cases++
    if ($condition) { "PASS: $name" }
    else { $script:fail++; "FAIL: $name ($detail)" }
}

function Assert-ThrowsCode($name, $code, [scriptblock]$sb) {
    $script:cases++
    try {
        & $sb | Out-Null
        $script:fail++
        "FAIL: $name (no throw)"
    } catch {
        $actual = $null
        if ($_.Exception.Data.Contains("Code")) { $actual = $_.Exception.Data["Code"] }
        if ("$actual" -ceq $code) { "PASS: $name" }
        else { $script:fail++; "FAIL: $name (code=[$actual] want=[$code] msg=$($_.Exception.Message))" }
    }
}

$here = Split-Path -Parent $MyInvocation.MyCommand.Definition
Import-Module (Join-Path $here "../scripts/lib/Common.psm1") -Force
Import-Module (Join-Path $here "../scripts/lib/Config.psm1") -Force

$skillRoot = Split-Path -Parent (Split-Path -Parent $here)
$defaultsPath = Join-Path $skillRoot "references/complexity-config.example.json"

$workspaceRoot = Join-Path $env:TEMP "complexity-check-tests"
if (-not (Test-Path -LiteralPath $workspaceRoot)) { New-Item -ItemType Directory -Path $workspaceRoot -Force | Out-Null }
$tmpRoot = Join-Path $workspaceRoot ("complexity-config-" + [Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $tmpRoot -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $tmpRoot "docs") -Force | Out-Null

try {
    # 1. 設定ファイル不在 -> 既定値のみ
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath
    Assert-Eq "C1 no project config uses defaults" $config["Mode"] "advisory"
    Assert-Eq "C2 no project config default timeout" $config["TimeoutSeconds"] 120
    Assert-Eq "C3 no project config default cyclomatic fail" $config["Thresholds"]["function"]["cyclomatic"]["fail"] 20
    Assert-Eq "C4 no project config default file fail" $config["Thresholds"]["file"]["cyclomaticTotal"]["fail"] $null

    # 2. 正常マージ: 部分プロジェクト設定が既定に深いマージ
    $projectConfigPath = Join-Path $tmpRoot "docs/complexity-config.json"
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"mode`": `"advisory`", `"thresholds`": { `"function`": { `"cyclomatic`": { `"fail`": 30 } } } }")
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath
    Assert-Eq "C5 partial merge keeps default warn" $config["Thresholds"]["function"]["cyclomatic"]["warn"] 10
    Assert-Eq "C6 partial merge overrides fail" $config["Thresholds"]["function"]["cyclomatic"]["fail"] 30

    # 3. overrides: 後勝ち・null 無効化
    $overrides = @{}
    $overrides["overrides"] = @(
        @{ path = "**/tests/**"; thresholds = @{ function = @{ length = @{ fail = 50 } } } },
        @{ path = "**/tests/**"; thresholds = @{ function = @{ length = @{ fail = $null } } } }
    )
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath -Overrides $overrides
    Assert-Eq "C7 overrides later wins with null disable" $config["Thresholds"]["function"]["length"]["fail"] $null

    # 4. overrides 深いマージ
    $overrides2 = @{}
    $overrides2["overrides"] = @(
        @{ path = "**/tests/**"; thresholds = @{ function = @{ length = @{ fail = 60 } } } }
    )
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath -Overrides $overrides2
    Assert-Eq "C8 override deep merge sets fail" $config["Thresholds"]["function"]["length"]["fail"] 60

    # 5. CLI thresholds の深いマージ（部分上書き）
    $overrides3 = @{}
    $overrides3["thresholds"] = @{ function = @{ cyclomatic = @{ warn = 12 } } }
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath -Overrides $overrides3
    Assert-Eq "C9 cli thresholds deep merge keeps fail" $config["Thresholds"]["function"]["cyclomatic"]["fail"] 30
    Assert-Eq "C10 cli thresholds deep merge sets warn" $config["Thresholds"]["function"]["cyclomatic"]["warn"] 12

    # 6. 未知 override キー -> warning + ignore
    $warnings = @()
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath -Overrides @{ futureField = "x" } -WarningVariable warnings
    Assert-True "C11 unknown override key warns" (@($warnings).Count -gt 0) "no warning"

    # 7. 順序違反
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"thresholds`": { `"function`": { `"cyclomatic`": { `"report`": 10, `"warn`": 8, `"fail`": 20 } } } }")
    Assert-ThrowsCode "C12 threshold order violation" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 8. 未知 schema
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v2`", `"mode`": `"advisory`" }")
    Assert-ThrowsCode "C13 unknown schema" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 9. 未対応 failOn
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"baselinePolicy`": { `"failOn`": `"new`" } }")
    Assert-ThrowsCode "C14 unsupported failOn" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 10. overrides path が絶対パス
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"overrides`": [ { `"path`": `"C:/evil/**`", `"thresholds`": { `"function`": { `"length`": { `"fail`": 10 } } } } ] }")
    Assert-ThrowsCode "C15 absolute glob override path" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 11. timeoutSeconds 範囲外
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"timeoutSeconds`": 0 }")
    Assert-ThrowsCode "C16 timeout out of range" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 12. include が文字列
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"include`": `"src/**`" }")
    Assert-ThrowsCode "C17 include must be array" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 13. thresholds が数値
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"thresholds`": 5 }")
    Assert-ThrowsCode "C18 thresholds must be object" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 14. mode 不正
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"mode`": `"strict`" }")
    Assert-ThrowsCode "C19 invalid mode" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 15. adapters.prefer 型違反
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"adapters`": { `"prefer`": { `"python`": `"ruff`" } } }")
    Assert-ThrowsCode "C20 prefer must be array" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 16. 閾値 0 未満
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"thresholds`": { `"function`": { `"cyclomatic`": { `"report`": -1, `"warn`": 10, `"fail`": 20 } } } }")
    Assert-ThrowsCode "C21 negative threshold" "COMPLEXITY_CONFIG_INVALID" { Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath }

    # 17. 単一要素配列が文字列に潰れない (既定の adapters.prefer.rust = ["clippy"])
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`" }")
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath
    Assert-True "C22 single-element prefer stays array" ($config["AdaptersPrefer"]["rust"] -is [System.Array]) "collapsed to scalar"

    # 18. Int64 の閾値は数値として許容される
    [System.IO.File]::WriteAllText($projectConfigPath, "{ `"schema`": `"complexity-config/v1`", `"thresholds`": { `"function`": { `"cyclomatic`": { `"report`": 8, `"warn`": 10, `"fail`": 3000000000 } } } }")
    $config = Get-ComplexityConfig -Root $tmpRoot -ConfigPath "docs/complexity-config.json" -DefaultsPath $defaultsPath
    Assert-Eq "C23 int64 threshold accepted" $config["Thresholds"]["function"]["cyclomatic"]["fail"] 3000000000
} finally {
    Remove-Item -LiteralPath $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue
}

"cases: $($script:cases), failures: $($script:fail)"
if ($script:fail -gt 0) { exit 1 }
exit 0
