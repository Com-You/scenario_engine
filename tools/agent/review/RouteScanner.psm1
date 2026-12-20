# RouteScanner.psm1 — api-inventory / review-security common route extraction
# Rule: PowerShell 5.1 / UTF-8 BOM

function Get-RouteInventory {
    <#
    .SYNOPSIS
      Extracts routes with auth guard info from Python (Flask/Django), Node (Express), Go (net/http, gin), and .NET (ASP.NET Core)
    #>
    param([string]$ProjectDir = ".")

    if (-not (Test-Path -LiteralPath $ProjectDir)) { Write-Host "[NG] ProjectDir not found: $ProjectDir" -ForegroundColor Red; return @() }
    $orig = Get-Location
    Set-Location -LiteralPath $ProjectDir
    try {
        $results = New-Object System.Collections.Generic.List[object]
        $files = @(Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
            $_.FullName -notmatch '\\(\.git|node_modules|\.venv[^\\/]*|venv|__pycache__|dist|build|\.next)(\\|$)'
        } | Where-Object { $_.Extension -match '\.(py|js|ts|jsx|tsx|go|cs)$' })

        $authPattern = '@login_required|@auth_required|@requires_auth|authenticate|authorize|@Authorize|Authorize\(|loginRequired|ensureAuthenticated|isAuthenticated|checkAuth|authMiddleware|requireAuth'

        foreach ($f in $files) {
            $rel = $f.FullName.Substring((Get-Location).Path.Length + 1)
            $text = $null; try { $text = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8) } catch { continue }
            if (-not $text) { continue }
            $lines = $text -split "`r?`n"

            # --- .NET ASP.NET Core handling (.cs) ---
            if ($f.Extension -eq ".cs") {
                $controllerRoute = $null
                $classHasAuthorize = $false
                for ($i=0; $i -lt $lines.Count; $i++) {
                    $line = $lines[$i]

                    # Detect class declaration to capture controller-level route/auth (contiguous attribute block)
                    if ($line -match '^\s*(public\s+|private\s+|internal\s+|protected\s+)?(partial\s+)?class\s+\w+') {
                        $blockStart = $i
                        while ($blockStart -gt 0 -and $lines[$blockStart - 1] -match '^\s*\[.*\]\s*$' ) { $blockStart-- }
                        # also allow blank lines inside attribute block: skip empty lines
                        # expand to include consecutive attribute lines ignoring blanks
                        $attrBlock = ""
                        if ($blockStart -lt $i) {
                            $tmpLines = @()
                            for ($b=$blockStart; $b -lt $i; $b++) {
                                if ($lines[$b].Trim() -ne "" ) { $tmpLines += $lines[$b] }
                            }
                            $attrBlock = ($tmpLines -join "`n")
                        } else {
                            # fallback: look back up to 10 lines for attributes if no strictly contiguous found (handles comments)
                            $start = [Math]::Max(0, $i - 10)
                            $attrBlock = ($lines[$start..($i-1)] -join "`n")
                        }
                        $classHasAuthorize = $attrBlock -match '\[Authorize'
                        $rMatch = [regex]::Match($attrBlock, '\[Route\s*\(\s*["'']([^"'']+)["'']')
                        if ($rMatch.Success) { $controllerRoute = $rMatch.Groups[1].Value } else { $controllerRoute = $null }
                        continue
                    }

                    # Detect ASP.NET Core route attributes: HttpGet/Post/etc. and Route
                    $httpMatch = [regex]::Match($line, '\[Http(Get|Post|Put|Delete|Patch|Options|Head)\b', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
                    if (-not $httpMatch.Success) { continue }

                    $verb = $httpMatch.Groups[1].Value.ToUpper()
                    $method = $verb

                    # Path extraction from Http attribute arg
                    $pathArg = $null
                    $pm = [regex]::Match($line, '\[Http\w+\s*\(\s*["'']([^"'']*)["'']')
                    if ($pm.Success) { $pathArg = $pm.Groups[1].Value }

                    # Determine final path: attribute arg or controller route
                    # Need method-level Route fallback: check contiguous attribute block containing this Http line
                    $combinedAttrBlock = $null
                    if (-not $pathArg) {
                        # Find contiguous attribute block containing i (attributes before/after Http)
                        $bStart = $i
                        while ($bStart -gt 0 -and $lines[$bStart - 1] -match '^\s*\[.*\]' ) { $bStart-- }
                        $bEnd = $i
                        while ($bEnd + 1 -lt $lines.Count -and $lines[$bEnd + 1] -match '^\s*\[.*\]' ) { $bEnd++ }
                        $combinedAttrBlock = ($lines[$bStart..$bEnd] -join "`n")
                        $rm2 = [regex]::Match($combinedAttrBlock, '\[Route\s*\(\s*["'']([^"'']+)["'']')
                        if ($rm2.Success) { $pathArg = $rm2.Groups[1].Value }
                    }

                    $finalPath = $null
                    if ($pathArg) {
                        if ($controllerRoute -and -not $pathArg.StartsWith("/")) {
                            $finalPath = ($controllerRoute.TrimEnd('/') + '/' + $pathArg.TrimStart('/'))
                        } else {
                            $finalPath = $pathArg
                        }
                    } elseif ($controllerRoute) {
                        $finalPath = $controllerRoute
                    } else {
                        $finalPath = "/"
                    }
                    $path = $finalPath

                    # Auth determination with .NET inheritance rules — use contiguous attribute block
                    $aStart = $i
                    while ($aStart -gt 0 -and $lines[$aStart - 1] -match '^\s*\[.*\]' ) { $aStart-- }
                    $aEnd = $i
                    while ($aEnd + 1 -lt $lines.Count -and $lines[$aEnd + 1] -match '^\s*\[.*\]' ) { $aEnd++ }
                    $attrWindow = ($lines[$aStart..$aEnd] -join "`n")
                    $methodHasAuthorize = $attrWindow -match '\[Authorize'
                    $methodHasAllowAnonymous = $attrWindow -match '\[AllowAnonymous'
                    $hasAuth = $false
                    $guardName = $null
                    if ($methodHasAllowAnonymous) {
                        # Intentionally public despite class-level Authorize -> exclude from A01
                        $hasAuth = $true
                        $guardName = "AllowAnonymous"
                    } elseif ($methodHasAuthorize) {
                        $hasAuth = $true
                        $guardName = "Authorize"
                    } elseif ($classHasAuthorize) {
                        $hasAuth = $true
                        $guardName = "Authorize (class)"
                    } else {
                        $hasAuth = $false
                    }

                    $obj = [pscustomobject]@{
                        Method = $method
                        Path = $path
                        File = $rel
                        Line = ($i+1)
                        HasAuthGuard = [bool]$hasAuth
                        AuthGuardName = $guardName
                    }
                    [void]$results.Add($obj)
                }
                continue
            }

            # Django path() is only meaningful in urlconf. PowerShell -match is case-insensitive,
            # so unrestricted path() also hits pathlib.Path(...) and similar.
            $isDjangoUrlConf = ($f.Extension -eq ".py") -and (($f.Name -eq "urls.py") -or ($text -match "django\.urls"))
            $isGoFile = ($f.Extension -eq ".go")

            for ($i=0; $i -lt $lines.Count; $i++) {
                $line = $lines[$i]
                $method = $null; $path = $null

                # Flask: @app.route("/path", methods=["GET","POST"])
                if ($line -match '@app\.route\s*\(\s*["'']([^"'']+)["'']') {
                    $path = $Matches[1]
                    $method = "GET"
                    if ($line -match 'methods\s*=\s*\[([^\]]+)\]') {
                        $mStr = $Matches[1]
                        if ($mStr -match '"POST"|''POST''') { $method = "POST" }
                        elseif ($mStr -match '"PUT"|''PUT''') { $method = "PUT" }
                        elseif ($mStr -match '"DELETE"|''DELETE''') { $method = "DELETE" }
                        elseif ($mStr -match '"PATCH"|''PATCH''') { $method = "PATCH" }
                    }
                }
                # Django: path('url/', views.func) or re_path. Method is not in path(); GET is a documented default.
                elseif ($isDjangoUrlConf -and ($line -match 'path\s*\(\s*["'']([^"'']+)["'']\s*,\s*([^\s,\)]+)')) {
                    $path = $Matches[1]
                    $method = "GET"
                }
                # Express: router.get("/path", ...) / app.get(...)
                elseif ($line -match '(router|app)\.(get|post|put|delete|patch|options|head)\s*\(\s*["'']([^"'']+)["'']') {
                    $method = $Matches[2].ToUpper()
                    $path = $Matches[3]
                }
                # Express: router.route("/path").get(
                elseif ($line -match 'router\.route\s*\(\s*["'']([^"'']+)["'']\s*\)\.(get|post|put|delete|patch)') {
                    $path = $Matches[1]; $method = $Matches[2].ToUpper()
                }
                # Go net/http: http.HandleFunc("/path", handler) - method agnostic, treat as GET
                elseif ($line -match 'http\.HandleFunc\s*\(\s*["'']([^"'']+)["'']') {
                    $path = $Matches[1]; $method = "GET"
                }
                # Go net/http: http.Handle("/path", handler)
                elseif ($line -match 'http\.Handle\s*\(\s*["'']([^"'']+)["'']') {
                    $path = $Matches[1]; $method = "GET"
                }
                # Go gin: router.GET("/path", handler). Case-sensitive uppercase; .get( must not match Python/JS.
                elseif ($isGoFile) {
                    $ginM = [regex]::Match($line, '\w+\.(GET|POST|PUT|DELETE|PATCH|OPTIONS|HEAD)\s*\(\s*["'']([^"'']+)["'']')
                    if ($ginM.Success) {
                        $method = $ginM.Groups[1].Value.ToUpper()
                        $path = $ginM.Groups[2].Value
                    }
                }

                if ($null -ne $path) {
                    # precise window: route to handler, stop before next route
                    $windowLines = @($line)
                    for ($k=$i+1; $k -lt [Math]::Min($lines.Count, $i+4); $k++) {
                        if ($lines[$k] -match '@app\.route|router\.(get|post|put|delete|patch)|path\s*\(|http\.HandleFunc|http\.Handle|\.(?i)(get|post|put|delete|patch|options|head)\s*\(') { break }
                        $windowLines += $lines[$k]
                        if ($lines[$k] -match '^\s*def\s+\w+|^\s*function|=>') { break }
                    }
                    $window = $windowLines -join "`n"
                    $hasAuth = $window -match $authPattern
                    $guardName = $null
                    if ($hasAuth) {
                        $m = [regex]::Match($window, $authPattern)
                        if ($m.Success) { $guardName = $m.Value }
                    }
                    $obj = [pscustomobject]@{
                        Method = $method
                        Path = $path
                        File = $rel
                        Line = ($i+1)
                        HasAuthGuard = [bool]$hasAuth
                        AuthGuardName = $guardName
                    }
                    [void]$results.Add($obj)
                }
            }
        }
        return @($results.ToArray())
    } finally {
        Set-Location -LiteralPath $orig
    }
}

Export-ModuleMember -Function Get-RouteInventory