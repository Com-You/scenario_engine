<#
.SYNOPSIS
  review-contract.ps1 — OpenAPI definition vs frontend call divergence (grep-based)
.DESCRIPTION
  Finds OpenAPI/Swagger, extracts paths+methods, scans frontend fetch/axios calls,
  reports Tier1 (unknown path/method) and Tier2 (property candidates / unused endpoints).
  -Fast is accepted but still runs (contract check is light).
  GraphQL/proto: SKIP (future).
  Exit: 0=OK / 1=重大 / 2=error
  Default -FailOn critical (ADR-007). Contract Tier1 is 警告 so default does not fail.
#>
param(
    [string]$ProjectDir=".",
    [switch]$Fast,
    [ValidateSet("critical","warning")][string]$FailOn="critical"
)

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

if (-not (Test-Path -LiteralPath $ProjectDir)) { Write-Host "[NG] ProjectDir not found: $ProjectDir" -ForegroundColor Red; exit 2 }
$ProjectDir = (Resolve-Path -LiteralPath $ProjectDir).Path
$origLoc = (Get-Location).Path
Set-Location -LiteralPath $ProjectDir
$harnessRoot = Split-Path -Parent $PSScriptRoot
if (-not $harnessRoot) { $harnessRoot = "library\harness" }
$reviewCommonCandidates = @(
    (Join-Path $PSScriptRoot "ReviewCommon.psm1"),
    (Join-Path $harnessRoot "review\ReviewCommon.psm1"),
    (Join-Path (Join-Path $harnessRoot "scripts") "review\ReviewCommon.psm1"),
    "library\harness\review\ReviewCommon.psm1",
    (Join-Path $PSScriptRoot "review\ReviewCommon.psm1")
)
$reviewCommonPath = $null
foreach ($c in $reviewCommonCandidates) { if (Test-Path -LiteralPath $c) { $reviewCommonPath = $c; break } }
if (-not $reviewCommonPath) { $reviewCommonPath = $reviewCommonCandidates[0] }
Import-Module $reviewCommonPath -Force

$result = New-ReviewResult -Tool "review-contract"
if ($Fast) { Write-Host "[info] -Fast accepted; contract check still runs (grep-based, light)" -ForegroundColor DarkGray }

Write-Host "[info] Contract Tier1: path/method not in OpenAPI; Tier2: property candidates / unused endpoints" -ForegroundColor Cyan
Write-Host "[info] GraphQL/proto: SKIP (future extension)" -ForegroundColor Yellow

function Normalize-ApiPath {
    param([string]$Path)
    if (-not $Path) { return "" }
    $p = $Path.Trim()
    if ($p -match '^https?://[^/]+(/.*)$') { $p = $Matches[1] }
    $q = $p.IndexOf('?')
    if ($q -ge 0) { $p = $p.Substring(0, $q) }
    if (-not $p.StartsWith('/')) { $p = '/' + $p }
    # strip template literal ${...} segments for matching against OpenAPI {param}
    $p = [regex]::Replace($p, '\$\{[^}]+\}', '{param}')
    return $p
}

function Test-PathMatchesOpenApi {
    param([string]$CallPath, [string]$OpenApiPath)
    $a = Normalize-ApiPath $CallPath
    $b = Normalize-ApiPath $OpenApiPath
    if ($a -eq $b) { return $true }
    # OpenAPI {id} vs call /123 or {param}
    $rx = '^' + ([regex]::Escape($b) -replace '\\\{[^}]+\\\}', '[^/]+') + '$'
    return [regex]::IsMatch($a, $rx)
}

function Get-OpenApiFromJson {
    param([string]$Text)
    $endpoints = @{}  # key "METHOD path" -> @{ path; method; props }
    $allProps = New-Object System.Collections.Generic.HashSet[string]
    try {
        $doc = $Text | ConvertFrom-Json -ErrorAction Stop
    } catch {
        return @{ Endpoints = $endpoints; Props = $allProps; Ok = $false }
    }
    if (-not $doc.paths) { return @{ Endpoints = $endpoints; Props = $allProps; Ok = $true } }
    foreach ($pathProp in $doc.paths.PSObject.Properties) {
        $path = [string]$pathProp.Name
        $pathItem = $pathProp.Value
        if (-not $pathItem) { continue }
        foreach ($methodProp in $pathItem.PSObject.Properties) {
            $method = ([string]$methodProp.Name).ToLowerInvariant()
            if ($method -notin @('get','post','put','patch','delete','head','options')) { continue }
            $op = $methodProp.Value
            $props = New-Object System.Collections.Generic.HashSet[string]
            try {
                if ($op.responses) {
                    foreach ($respProp in $op.responses.PSObject.Properties) {
                        $resp = $respProp.Value
                        $schemas = @()
                        if ($resp.content) {
                            foreach ($ct in $resp.content.PSObject.Properties) {
                                if ($ct.Value.schema) { $schemas += $ct.Value.schema }
                            }
                        }
                        if ($resp.schema) { $schemas += $resp.schema }
                        foreach ($schema in $schemas) {
                            $toWalk = @($schema)
                            if ($schema.properties) { }
                            elseif ($schema.items -and $schema.items.properties) { $toWalk = @($schema.items) }
                            elseif ($schema.'$ref') { continue }
                            foreach ($sch in $toWalk) {
                                if (-not $sch.properties) { continue }
                                foreach ($pp in $sch.properties.PSObject.Properties) {
                                    [void]$props.Add($pp.Name)
                                    [void]$allProps.Add($pp.Name)
                                }
                            }
                        }
                    }
                }
            } catch { }
            $key = "$method $path"
            $endpoints[$key] = @{ path = $path; method = $method; props = $props }
        }
    }
    return @{ Endpoints = $endpoints; Props = $allProps; Ok = $true }
}

function Get-OpenApiFromYaml {
    param([string]$Text)
    $endpoints = @{}
    $allProps = New-Object System.Collections.Generic.HashSet[string]
    $lines = $Text -split "`r?`n"
    $inPaths = $false
    $pathsIndent = -1
    $currentPath = $null
    $pathIndent = -1
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        if ($line -match '^\s*#') { continue }
        if (-not $inPaths) {
            if ($line -match '^(paths)\s*:') {
                $inPaths = $true
                $pathsIndent = 0
                if ($line -match '^(\s+)') { $pathsIndent = $Matches[1].Length }
            }
            continue
        }
        # left paths section when a top-level key appears (no indent or same as paths parent)
        if ($line -match '^[A-Za-z0-9_-]+\s*:' -and $line -notmatch '^\s') {
            if ($line -notmatch '^paths\s*:') { break }
        }
        if ($line -match '^(\s+)(/[^\s:]*?)\s*:') {
            $ind = $Matches[1].Length
            if ($ind -gt $pathsIndent) {
                $currentPath = $Matches[2].Trim()
                $pathIndent = $ind
                continue
            }
        }
        if ($null -ne $currentPath -and $line -match '^(\s+)(get|post|put|patch|delete|head|options)\s*:') {
            $ind = $Matches[1].Length
            if ($ind -gt $pathIndent) {
                $method = $Matches[2].ToLowerInvariant()
                $key = "$method $currentPath"
                $endpoints[$key] = @{ path = $currentPath; method = $method; props = (New-Object System.Collections.Generic.HashSet[string]) }
            }
            continue
        }
        # best-effort: properties: under responses (collect bare keys at deeper indent)
        if ($line -match '^\s+properties\s*:') {
            $propBase = 0
            if ($line -match '^(\s+)') { $propBase = $Matches[1].Length }
            for ($j = $i + 1; $j -lt $lines.Count; $j++) {
                $pl = $lines[$j]
                if ($pl -match '^(\s+)([A-Za-z_][A-Za-z0-9_]*)\s*:') {
                    $pind = $Matches[1].Length
                    if ($pind -le $propBase) { break }
                    if ($pind -eq $propBase + 2 -or $pind -eq $propBase + 4) {
                        [void]$allProps.Add($Matches[2])
                    } elseif ($pind -lt $propBase + 2) { break }
                } elseif ($pl -match '^\s*#' ) { continue }
                elseif ($pl -match '^\s*$') { continue }
                elseif ($pl -match '^(\s+)') {
                    if ($Matches[1].Length -le $propBase) { break }
                } else { break }
            }
        }
    }
    return @{ Endpoints = $endpoints; Props = $allProps; Ok = $true }
}

function Find-FrontendCalls {
    $calls = @()  # @{ method; path; file; line }
    $feDirs = @('src','app','frontend','client','web')
    $root = (Get-Location).Path
    $files = @()
    foreach ($d in $feDirs) {
        $full = Join-Path $root $d
        if (-not (Test-Path -LiteralPath $full)) { continue }
        $files += @(Get-ChildItem -LiteralPath $full -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
            $_.Extension -match '\.(js|jsx|ts|tsx|mjs|cjs|vue)$' -and
            $_.Name -notmatch '\.(test|spec)\.' -and
            $_.FullName -notmatch '[\\/]node_modules[\\/]' -and
            $_.FullName -notmatch '[\\/](\.git|dist|build|\.next)[\\/]'
        })
    }
    $fetchRx = [regex]'fetch\s*\(\s*[`''"]([^`''"?]+)[`''"]'
    $axiosMethodRx = [regex]'axios\.(get|post|put|patch|delete|head|options)\s*\(\s*[`''"]([^`''"?]+)[`''"]'
    $axiosObjUrlRx = [regex]'axios\s*\(\s*\{([^}]{0,400})\}'
    foreach ($f in $files) {
        $rel = $f.FullName.Substring($root.Length + 1) -replace '\\','/'
        $text = $null
        try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
        if ($text.IndexOf([char]0) -ge 0) { continue }
        $lines = $text -split "`r?`n"
        for ($li = 0; $li -lt $lines.Count; $li++) {
            $line = $lines[$li]
            foreach ($m in $fetchRx.Matches($line)) {
                $calls += @{ method = 'get'; path = $m.Groups[1].Value; file = $rel; line = ($li + 1) }
            }
            foreach ($m in $axiosMethodRx.Matches($line)) {
                $calls += @{ method = $m.Groups[1].Value.ToLowerInvariant(); path = $m.Groups[2].Value; file = $rel; line = ($li + 1) }
            }
            foreach ($m in $axiosObjUrlRx.Matches($line)) {
                $block = $m.Groups[1].Value
                $url = $null; $method = 'get'
                if ($block -match 'url\s*:\s*[`''"]([^`''"?]+)[`''"]') { $url = $Matches[1] }
                if ($block -match 'method\s*:\s*[`''"](\w+)[`''"]') { $method = $Matches[1].ToLowerInvariant() }
                if ($url) {
                    $calls += @{ method = $method; path = $url; file = $rel; line = ($li + 1) }
                }
            }
            # property access candidates: data.foo / res.data.foo (not data[key])
            # collected later from full text per file below
        }
        # multi-line axios({ ... }) — best-effort already on single line
    }
    return @{ Calls = $calls; Files = $files }
}

# --- Step 1: find definition ---
# Search order: openapi.yaml is the current standard (OpenAPI 3.x).
# swagger.* variants are legacy (pre-2016 naming) and checked last.
# First match wins; recommended location is docs/openapi.yaml.
$openapiRelCandidates = @(
    'docs/openapi.yaml', 'docs/openapi.yml', 'docs/openapi.json',
    'docs/swagger.yaml', 'docs/swagger.yml', 'docs/swagger.json',
    'openapi.yaml', 'openapi.yml', 'openapi.json',
    'swagger.yaml', 'swagger.yml', 'swagger.json'
)
$openapiPath = $null
foreach ($rel in $openapiRelCandidates) {
    $p = Join-Path (Get-Location) ($rel -replace '/','\')
    if (Test-Path -LiteralPath $p) { $openapiPath = $p; break }
}

$hasInventory = Test-Path -LiteralPath (Join-Path (Get-Location) 'docs\api-inventory.md')
$hasGraphql = (Test-Path -LiteralPath (Join-Path (Get-Location) 'docs\schema.graphql')) -or
              (Test-Path -LiteralPath (Join-Path (Get-Location) 'schema.graphql'))
$protoFiles = @(Get-ChildItem -Recurse -Filter *.proto -File -ErrorAction SilentlyContinue | Where-Object {
    $_.FullName -notmatch '[\\/](node_modules|\.git)[\\/]'
} | Select-Object -First 1)

if (-not $openapiPath) {
    if ($hasGraphql -or $protoFiles.Count -gt 0) {
        Write-Host "[SKIP] GraphQL/proto definition found but OpenAPI contract check is not implemented yet (future)" -ForegroundColor Yellow
        $outPath = Join-Path (Get-Location) "docs\.review-contract.json"
        Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
        Write-ReviewSummary -Result $result -FailOn $FailOn
        exit 0
    }
    if ($hasInventory) {
        Add-Tier2Candidate -Result $result -Id "CONTRACT-no-openapi" -File "docs/api-inventory.md" -Line 0 -Note "docs/api-inventory.md only — recommend machine-readable OpenAPI (docs/openapi.yaml)"
        Write-Host "[info] api-inventory.md found without OpenAPI — Tier2 recommendation recorded" -ForegroundColor Yellow
        $outPath = Join-Path (Get-Location) "docs\.review-contract.json"
        Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
        Write-ReviewSummary -Result $result -FailOn $FailOn
        exit (Get-ExitCode -Result $result -FailOn $FailOn)
    }
    Write-Host "[SKIP] No OpenAPI definition found. Create docs/openapi.yaml to enable contract divergence detection." -ForegroundColor Yellow
    $outPath = Join-Path (Get-Location) "docs\.review-contract.json"
    Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
    Write-ReviewSummary -Result $result -FailOn $FailOn
    exit 0
}

$relOpenApi = $openapiPath.Substring((Get-Location).Path.Length + 1) -replace '\\','/'
Write-Host ("[info] OpenAPI: {0}" -f $relOpenApi) -ForegroundColor Cyan
$defText = [System.IO.File]::ReadAllText($openapiPath, [System.Text.Encoding]::UTF8)
$parsed = $null
if ($openapiPath -match '\.json$') {
    $parsed = Get-OpenApiFromJson -Text $defText
} else {
    $parsed = Get-OpenApiFromYaml -Text $defText
}
if (-not $parsed.Ok) {
    Write-Host "[WARN] Failed to parse OpenAPI; skipping contract checks" -ForegroundColor Yellow
    $outPath = Join-Path (Get-Location) "docs\.review-contract.json"
    Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
    Write-ReviewSummary -Result $result -FailOn $FailOn
    exit 0
}

$endpoints = $parsed.Endpoints
$schemaProps = $parsed.Props
Write-Host ("[info] Endpoints in definition: {0}" -f $endpoints.Count) -ForegroundColor Cyan

# --- Step 3: frontend scan ---
$fe = Find-FrontendCalls
$calls = $fe.Calls
Write-Host ("[info] Frontend API calls found: {0}" -f $calls.Count) -ForegroundColor Cyan

$calledKeys = New-Object System.Collections.Generic.HashSet[string]

foreach ($call in $calls) {
    $nPath = Normalize-ApiPath $call.path
    $method = $call.method.ToLowerInvariant()
    $matchedPath = $null
    $matchedMethod = $false
    foreach ($ek in $endpoints.Keys) {
        $ep = $endpoints[$ek]
        if (Test-PathMatchesOpenApi -CallPath $nPath -OpenApiPath $ep.path) {
            $matchedPath = $ep.path
            if ($ep.method -eq $method) {
                $matchedMethod = $true
                [void]$calledKeys.Add($ek)
                break
            }
        }
    }
    if (-not $matchedPath) {
        # path may match another method only
        $anyPath = $false
        foreach ($ek in $endpoints.Keys) {
            if (Test-PathMatchesOpenApi -CallPath $nPath -OpenApiPath $endpoints[$ek].path) { $anyPath = $true; break }
        }
        if (-not $anyPath) {
            Add-Tier1Finding -Result $result -Id "CONTRACT-unknown-path" -Severity "警告" -File $call.file -Line $call.line -Detail ("call path not in OpenAPI: $method $nPath")
        } else {
            Add-Tier1Finding -Result $result -Id "CONTRACT-unknown-method" -Severity "警告" -File $call.file -Line $call.line -Detail ("method not allowed for path: $method $nPath")
        }
    } elseif (-not $matchedMethod) {
        Add-Tier1Finding -Result $result -Id "CONTRACT-unknown-method" -Severity "警告" -File $call.file -Line $call.line -Detail ("method not allowed for path: $method $nPath")
    }
}

# unused endpoints Tier2
foreach ($ek in $endpoints.Keys) {
    if (-not $calledKeys.Contains($ek)) {
        $ep = $endpoints[$ek]
        Add-Tier2Candidate -Result $result -Id "CONTRACT-unused-endpoint" -File $relOpenApi -Line 0 -Note ("defined but never called from FE: {0} {1}" -f $ep.method.ToUpperInvariant(), $ep.path)
    }
}

# property access Tier2 (best-effort; skip if no schema props)
if ($schemaProps.Count -gt 0) {
    $propRx = [regex]'(?:res\.)?data\.([A-Za-z_][A-Za-z0-9_]*)'
    foreach ($f in $fe.Files) {
        $rel = $f.FullName.Substring((Get-Location).Path.Length + 1) -replace '\\','/'
        $text = $null
        try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
        $lines = $text -split "`r?`n"
        for ($li = 0; $li -lt $lines.Count; $li++) {
            foreach ($m in $propRx.Matches($lines[$li])) {
                $name = $m.Groups[1].Value
                if ($name -in @('map','filter','forEach','length','then','catch','json','data')) { continue }
                if (-not $schemaProps.Contains($name)) {
                    Add-Tier2Candidate -Result $result -Id "CONTRACT-unknown-property" -File $rel -Line ($li + 1) -Note ("property '$name' not in OpenAPI response schema properties (best-effort)")
                }
            }
        }
    }
} else {
    Write-Host "[info] Response schema properties not extracted — skipping property Tier2 check" -ForegroundColor DarkGray
}

$outPath = Join-Path (Get-Location) "docs\.review-contract.json"
Save-ReviewJson -Result $result -Path $outPath -FailOn $FailOn
Write-ReviewSummary -Result $result -FailOn $FailOn
Set-Location -LiteralPath $origLoc
$code = Get-ExitCode -Result $result -FailOn $FailOn
exit $code