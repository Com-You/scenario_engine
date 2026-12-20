# Config.psm1 - complexity-check の設定読込・マージ・検証・CLI 上書き
# 利用者: measure-complexity.ps1 (entry: 引数解釈・終了コードのみ)
# 依存: PowerShell 5.1+ (.NET Framework 4.x)。外部モジュールに依存しない。
#        Common.psm1 (Read-JsonFile / Resolve-ContainedPath / New-ComplexityError) を利用する。
# 注意: パス比較は Windows では大小無視、他 OS では区別する。

Import-Module (Join-Path $PSScriptRoot 'Common.psm1') -ErrorAction Stop

$script:ComplexityConfigKnownKeys = @("schema", "mode", "baseline", "include", "exclude", "timeoutSeconds", "thresholds", "baselinePolicy", "gate", "heuristic", "adapters", "overrides")

$script:ComplexityBuiltInDefaults = @{
    schema = "complexity-config/v1"
    mode = "advisory"
    baseline = "docs/complexity-baseline.json"
    include = @("**/*.py", "**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx", "**/*.go", "**/*.rs", "**/*.ps1")
    exclude = @("**/node_modules/**", "**/.venv/**", "**/dist/**", "**/build/**", "**/generated/**", "**/*.min.*")
    timeoutSeconds = 120
    thresholds = @{
        function = @{
            cyclomatic = @{ report = 8; warn = 10; fail = 20 }
            cognitive = @{ report = 8; warn = 10; fail = 15 }
            nestingDepth = @{ report = 3; warn = 4; fail = 6 }
            length = @{ report = 40; warn = 50; fail = 100 }
            parameters = @{ report = 4; warn = 5; fail = 7 }
        }
        file = @{
            cyclomaticTotal = @{ report = 80; warn = 100; fail = $null }
        }
    }
    baselinePolicy = @{ failOn = "new-or-worse" }
    gate = @{ allowNoTools = $false }
    heuristic = @{ canFail = $false }
    adapters = @{
        prefer = @{
            python = @("ruff")
            typescript = @("eslint", "biome")
            javascript = @("eslint", "biome")
            go = @("golangci-lint")
            rust = @("clippy")
            powershell = @("heuristic-powershell")
        }
    }
    overrides = @(
        @{ path = "**/tests/**"; thresholds = @{ function = @{ length = @{ fail = $null } } } }
    )
}

function ConvertTo-ComplexityConfigHashtable {
    param($Value)
    if ($null -eq $Value) { return $null }
    if ($Value -is [System.Collections.IDictionary]) {
        $h = @{}
        foreach ($k in @($Value.Keys)) { $h[$k] = ConvertTo-ComplexityConfigHashtable -Value $Value[$k] }
        return $h
    }
    if ($Value -is [System.Array]) {
        $items = @()
        foreach ($item in @($Value)) { $items += @(ConvertTo-ComplexityConfigHashtable -Value $item) }
        return ,$items
    }
    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        $h = @{}
        foreach ($p in @($Value.PSObject.Properties)) {
            if ($p.MemberType -eq "NoteProperty" -or $p.MemberType -eq "Property") { $h[$p.Name] = ConvertTo-ComplexityConfigHashtable -Value $p.Value }
        }
        return $h
    }
    return $Value
}

function Merge-ComplexityConfigDeep {
    param($Base, $Override)
    if ($null -eq $Override) { return $Base }
    if ($null -eq $Base) { return $Override }
    if (($Base -is [System.Collections.IDictionary]) -and ($Override -is [System.Collections.IDictionary])) {
        $result = @{}
        foreach ($k in @($Base.Keys)) { $result[$k] = $Base[$k] }
        foreach ($k in @($Override.Keys)) {
            $baseValue = $null
            $hasBase = $false
            if ($result.Contains($k)) { $hasBase = $true; $baseValue = $result[$k] }
            $overrideValue = $Override[$k]
            if ($hasBase -and $baseValue -is [System.Collections.IDictionary] -and $overrideValue -is [System.Collections.IDictionary]) {
                $result[$k] = Merge-ComplexityConfigDeep -Base $baseValue -Override $overrideValue
            } else {
                $result[$k] = $overrideValue
            }
        }
        return $result
    }
    return $Override
}

function Test-ComplexityConfigIsNumber {
    param($Value)
    if ($null -eq $Value) { return $false }
    return ($Value -is [int] -or $Value -is [long] -or $Value -is [short] -or $Value -is [byte] -or
        $Value -is [uint32] -or $Value -is [uint64] -or $Value -is [double] -or $Value -is [single] -or
        $Value -is [decimal] -or $Value -is [float])
}

function Test-ComplexityConfigIsRelativeGlob {
    param([string]$Pattern)
    if ([string]::IsNullOrWhiteSpace($Pattern)) { return $false }
    if ([System.IO.Path]::IsPathRooted($Pattern)) { return $false }
    $normalized = $Pattern.Replace([char]92, [char]47)
    if ($normalized.StartsWith("/")) { return $false }
    foreach ($segment in ($normalized -split "/")) {
        if ($segment -eq "..") { return $false }
    }
    return $true
}

function Assert-ComplexityConfigValid {
    param($Config)
    if ($null -eq $Config) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config is empty.") }
    $schema = [string]$Config["schema"]
    if ($schema -ne "complexity-config/v1") {
        throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Unsupported complexity config schema: " + $schema + "."))
    }
    foreach ($k in @($Config.Keys)) {
        if ($script:ComplexityConfigKnownKeys -notcontains [string]$k) { Write-Warning ("Unknown complexity-config key ignored: " + $k) }
    }
    $mode = [string]$Config["mode"]
    if ($mode -ne "advisory" -and $mode -ne "gate") {
        throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Unsupported complexity config mode: " + $mode + "."))
    }
    $timeoutSeconds = $Config["timeoutSeconds"]
    if (-not (Test-ComplexityConfigIsNumber -Value $timeoutSeconds)) {
        throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config timeoutSeconds must be a number.")
    }
    if ($timeoutSeconds -lt 1 -or $timeoutSeconds -gt 3600) {
        throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config timeoutSeconds out of range: " + $timeoutSeconds + "."))
    }
    $failOn = "new-or-worse"
    if ($null -ne $Config["baselinePolicy"]) {
        $bp = $Config["baselinePolicy"]
        if ($bp -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config baselinePolicy must be an object.") }
        $failOnValue = $bp["failOn"]
        if ([string]$failOnValue -ne "new-or-worse") { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Unsupported complexity baselinePolicy.failOn: " + [string]$failOnValue + ".")) }
        $failOn = [string]$failOnValue
    }
    if ($null -ne $Config["adapters"]) {
        $adaptersObj = $Config["adapters"]
        if ($adaptersObj -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config adapters must be an object.") }
        if ($adaptersObj.Contains("prefer")) {
            $preferObj = $adaptersObj["prefer"]
            if ($preferObj -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config adapters.prefer must be an object.") }
            foreach ($lang in @($preferObj.Keys)) {
                $tools = $preferObj[$lang]
                if ($tools -isnot [System.Array]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config adapters.prefer[" + [string]$lang + "] must be an array of tool ids.")) }
                foreach ($tool in @($tools)) { if ([string]$tool -eq "") { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config adapters.prefer entries must be non-empty strings.") } }
            }
        }
    }
    foreach ($key in @("include", "exclude")) {
        $patterns = $Config[$key]
        if ($null -eq $patterns) { continue }
        if ($patterns -isnot [System.Array]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config " + $key + " must be an array of globs.")) }
        foreach ($pattern in @($patterns)) {
            if (-not (Test-ComplexityConfigIsRelativeGlob -Pattern ([string]$pattern))) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config " + $key + " must be root-relative globs: " + [string]$pattern + ".")) }
        }
    }
    $overridesValue = $Config["overrides"]
    if ($null -ne $overridesValue) {
        if ($overridesValue -isnot [System.Array]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config overrides must be an array.") }
        foreach ($entry in @($overridesValue)) {
            if ($entry -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config overrides entries must be objects.") }
            $entryPath = $entry["path"]
            if ($null -eq $entryPath) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config overrides entries require a path.") }
            if (-not (Test-ComplexityConfigIsRelativeGlob -Pattern ([string]$entryPath))) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config overrides path must be root-relative glob: " + [string]$entryPath + ".")) }
            $entryThresholds = $entry["thresholds"]
            if ($null -ne $entryThresholds) {
                if ($entryThresholds -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config overrides thresholds must be an object.") }
            }
        }
    }
    $thresholds = $Config["thresholds"]
    if ($null -eq $thresholds) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config thresholds is required.") }
    if ($thresholds -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message "Complexity config thresholds must be an object.") }
    $knownMetrics = @("cyclomatic", "cognitive", "nestingDepth", "length", "parameters", "cyclomaticTotal")
    foreach ($scopeName in @($thresholds.Keys)) {
        $scope = $thresholds[$scopeName]
        if ($scope -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config thresholds." + [string]$scopeName + " must be an object.")) }
        foreach ($metricName in @($scope.Keys)) {
            if ($knownMetrics -notcontains [string]$metricName) { Write-Warning ("Unknown complexity-config threshold metric ignored: " + [string]$metricName + ".") }
            $metric = $scope[$metricName]
            if ($metric -isnot [System.Collections.IDictionary]) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config thresholds." + [string]$scopeName + "." + [string]$metricName + " must be an object.")) }
            $values = @()
            foreach ($levelName in @("report", "warn", "fail")) {
                $levelValue = $metric[$levelName]
                if ($null -eq $levelValue) { continue }
                if (-not (Test-ComplexityConfigIsNumber -Value $levelValue)) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config thresholds." + [string]$scopeName + "." + [string]$metricName + "." + [string]$levelName + " must be a number or null.")) }
                if ($levelValue -lt 0) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config thresholds." + [string]$scopeName + "." + [string]$metricName + "." + [string]$levelName + " must be 0 or greater.")) }
                $values += $levelValue
            }
            if ($values.Count -ge 2) {
                for ($i = 1; $i -lt $values.Count; $i++) {
                    if (-not ($values[$i - 1] -lt $values[$i])) { throw (New-ComplexityError -Code COMPLEXITY_CONFIG_INVALID -Message ("Complexity config thresholds." + [string]$scopeName + "." + [string]$metricName + " must satisfy report < warn < fail.")) }
                }
            }
        }
    }
}

function Get-ComplexityConfig {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Root,
        [string]$ConfigPath = "docs/complexity-config.json",
        [string]$DefaultsPath = "references/complexity-config.example.json",
        [hashtable]$Overrides = @{}
    )

    $moduleRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    $defaultsPathValue = $DefaultsPath
    if (-not [System.IO.Path]::IsPathRooted($defaultsPathValue)) { $defaultsPathValue = Join-Path $moduleRoot $DefaultsPath }
    $defaults = $script:ComplexityBuiltInDefaults
    if (Test-Path -LiteralPath $defaultsPathValue) { $defaults = ConvertTo-ComplexityConfigHashtable -Value (Read-JsonFile -Path $defaultsPathValue) }

    $resolvedConfigPath = Resolve-ContainedPath -Root $Root -Path $ConfigPath
    $project = @{}
    if (Test-Path -LiteralPath $resolvedConfigPath) { $project = ConvertTo-ComplexityConfigHashtable -Value (Read-JsonFile -Path $resolvedConfigPath) }

    $finalConfig = Merge-ComplexityConfigDeep -Base $defaults -Override $project
    $finalThresholds = $finalConfig["thresholds"]

    foreach ($key in @($Overrides.Keys)) {
        $keyString = [string]$key
        $value = $Overrides[$key]
        if ($keyString -eq "overrides") {
            if ($value -is [System.Array]) { $entries = @($value) } else { $entries = @($value) }
            foreach ($entry in $entries) {
                if ($entry -is [System.Collections.IDictionary]) {
                    $overrideThresholds = $entry["thresholds"]
                    if ($null -ne $overrideThresholds) { $finalThresholds = Merge-ComplexityConfigDeep -Base $finalThresholds -Override $overrideThresholds }
                }
            }
        } elseif ($keyString.IndexOf("*") -ge 0 -or $keyString.IndexOf("?") -ge 0) {
            $finalThresholds = Merge-ComplexityConfigDeep -Base $finalThresholds -Override $value
        } else {
            switch ($keyString) {
                "mode" { $finalConfig["mode"] = $value }
                "baseline" { $finalConfig["baseline"] = $value }
                "baselinePolicy" { $finalConfig["baselinePolicy"] = Merge-ComplexityConfigDeep -Base $finalConfig["baselinePolicy"] -Override $value }
                "gate" { $finalConfig["gate"] = Merge-ComplexityConfigDeep -Base $finalConfig["gate"] -Override $value }
                "heuristic" { $finalConfig["heuristic"] = Merge-ComplexityConfigDeep -Base $finalConfig["heuristic"] -Override $value }
                "adapters" { $finalConfig["adapters"] = Merge-ComplexityConfigDeep -Base $finalConfig["adapters"] -Override $value }
                "timeoutSeconds" { $finalConfig["timeoutSeconds"] = $value }
                "thresholds" { $finalThresholds = Merge-ComplexityConfigDeep -Base $finalThresholds -Override $value }
                default { Write-Warning ("Unknown complexity-check override ignored: " + $keyString) }
            }
        }
    }
    $finalConfig["thresholds"] = $finalThresholds

    Assert-ComplexityConfigValid -Config $finalConfig

    $overridesOut = @()
    if ($null -ne $finalConfig["overrides"]) { $overridesOut = @($finalConfig["overrides"]) }

    return @{
        Schema = $finalConfig["schema"]
        Mode = $finalConfig["mode"]
        BaselinePath = $finalConfig["baseline"]
        Include = @($finalConfig["include"])
        Exclude = @($finalConfig["exclude"])
        TimeoutSeconds = $finalConfig["timeoutSeconds"]
        Thresholds = $finalConfig["thresholds"]
        BaselinePolicy = $finalConfig["baselinePolicy"]
        Gate = $finalConfig["gate"]
        Heuristic = $finalConfig["heuristic"]
        AdaptersPrefer = $finalConfig["adapters"]["prefer"]
        Overrides = $overridesOut
    }
}

Export-ModuleMember -Function Get-ComplexityConfig
