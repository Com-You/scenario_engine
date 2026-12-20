# PluginPolicy モジュール(ポリシー解決の純関数)
# 利用者: verify.ps1 / mutation プラグイン
# 注意: UTF-8 BOM 必須・PS5.1/pwsh7 両対応・副作用なし

function Import-PluginPolicyConfig {
    <#
    .SYNOPSIS
      ポリシー設定 JSON を読み取り、ハッシュテーブルで返す
    .DESCRIPTION
      ファイル不在・null・破損時は例外を投げず、@{ Config = $null; Reason = "..." } を返す
      verify.ps1 側で判断して継続できるようにするため
    .PARAMETER Path
      設定ファイルのパス(docs/verify-policies.json 想定)
    .OUTPUTS
      @{ Config = [hashtable]|$null; Reason = [string] }
    #>
    param(
        [Parameter(Mandatory=$true, Position=0)]
        [string]$Path
    )

    if (-not (Test-Path -LiteralPath $Path)) {
        return @{ Config = $null; Reason = "FileNotFound" }
    }

    try {
        $content = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
        if (-not $content -or $content.Trim() -eq "") {
            return @{ Config = $null; Reason = "EmptyFile" }
        }
        $config = $content | ConvertFrom-Json -ErrorAction Stop
        if ($null -eq $config) {
            return @{ Config = $null; Reason = "NullJson" }
        }
        $map = @{}
        foreach ($prop in $config.PSObject.Properties) {
            $map[$prop.Name] = $prop.Value
        }
        return @{ Config = $map; Reason = "Success" }
    }
    catch {
        return @{ Config = $null; Reason = "ParseError: $($_.Exception.Message)" }
    }
}

function Test-PluginPolicyName {
    <#
    .SYNOPSIS
      プラグイン名がポリシー名として有効かを検証する
    .DESCRIPTION
      パターン: ^[a-zA-Z][a-zA-Z0-9-]*$
      パス構築禁止の構造的防止(../evil 脱獄を防ぐため名前からパスを作らない)
    .PARAMETER Name
      検証するプラグイン名
    .OUTPUTS
      [bool] true=有効 / false=無効
    #>
    param(
        [Parameter(Mandatory=$false, Position=0)]
        [string]$Name
    )

    if (-not $Name) { return $false }
    return $Name -match '^[a-zA-Z][a-zA-Z0-9-]*$'
}

function Resolve-PluginPolicy {
    <#
    .SYNOPSIS
      設定マップと CLI 上書きから、各プラグインの実効ポリシー値を解決する
    .DESCRIPTION
      優先順位: CLI上書き(-SetPlugin) > 設定ファイル > 既定値(未指定は on 相当)
      有効値: off / on / release
    .PARAMETER ConfigMap
      Import-PluginPolicyConfig の Config 出力(ハッシュテーブルまたは $null)
    .PARAMETER CliOverrides
      -SetPlugin で渡される "name=value" 形式の文字列配列
    .OUTPUTS
      [hashtable] キー=プラグイン名、値=実効値(off/on/release)
    #>
    param(
        [Parameter(Mandatory=$false)]
        [hashtable]$ConfigMap = @{},

        [Parameter(Mandatory=$false)]
        [string[]]$CliOverrides = @()
    )

    $result = @{}

    # 設定ファイルからベースラインを構築
    if ($ConfigMap) {
        foreach ($key in $ConfigMap.Keys) {
            if (Test-PluginPolicyName -Name $key) {
                $val = $ConfigMap[$key]
                # config 側は人が書くため寛容: ToLowerInvariant() で正規化してから格納
                # CLI(-SetPlugin) 側は Test-PluginPolicyOverrideFormat/Resolve-PluginPolicy で -cmatch を使い厳格に検証する
                $normalized = ("$val").ToLowerInvariant()
                if ($normalized -in @("off", "on", "release")) {
                    $result[$key] = $normalized
                }
                else {
                    $result[$key] = "on"
                }
            }
        }
    }

    # CLI 上書きを適用(優先)
    if ($CliOverrides) {
        foreach ($override in $CliOverrides) {
            if (-not $override) { continue }
            if ($override -cmatch '^([a-zA-Z][a-zA-Z0-9-]*)=(off|on|release)$') {
                $name = $Matches[1]
                $value = $Matches[2]
                $result[$name] = $value
            }
            # 不正形式は無視(verify.ps1 側でバリデーションして exit 2 にする)
        }
    }

    return $result
}

function Test-PluginShouldRun {
    <#
    .SYNOPSIS
      実効ポリシー値と Phase から、プラグインを実行すべきかを判定する
    .DESCRIPTION
      off  -> false
      on   -> true
      release -> -Phase が "release" のときのみ true
    .PARAMETER EffectiveValue
      Resolve-PluginPolicy が返す実効値(off/on/release)
    .PARAMETER Phase
      verify.ps1 の -Phase パラメータ(既定 "")
    .OUTPUTS
      [bool] true=実行 / false=スキップ
    #>
    param(
        [Parameter(Mandatory=$true, Position=0)]
        [ValidateSet("off", "on", "release")]
        [string]$EffectiveValue,

        [Parameter(Mandatory=$false)]
        [string]$Phase = ""
    )

    switch ($EffectiveValue) {
        "off" { return $false }
        "on"  { return $true }
        "release" { return ($Phase -eq "release") }
        default { return $true }
    }
}

function Test-PluginPolicyOverrideFormat {
    <#
    .SYNOPSIS
      -SetPlugin 形式の文字列が有効かを検証する
    .DESCRIPTION
      パターン: ^[a-zA-Z][a-zA-Z0-9-]*=(off|on|release)$
      不正な場合、verify.ps1 側で Write-Error して exit 2 するために判定関数を提供
    .PARAMETER Override
      検証する "name=value" 文字列
    .OUTPUTS
      [bool] true=有効 / false=無効
    #>
    param(
        [Parameter(Mandatory=$false, Position=0)]
        [string]$Override
    )

    if (-not $Override) { return $false }
    return $Override -cmatch '^[a-zA-Z][a-zA-Z0-9-]*=(off|on|release)$'
}

Export-ModuleMember -Function Import-PluginPolicyConfig, Test-PluginPolicyName, Resolve-PluginPolicy, Test-PluginShouldRun, Test-PluginPolicyOverrideFormat