# Web browser game (package.json with build script + Vite/Webpack)
if (Test-Path "package.json") {
    $pkg = Get-Content "package.json" -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    $scripts = @()
    if ($pkg -and $pkg.scripts) { $scripts = @($pkg.scripts.PSObject.Properties.Name) }
    # Web ゲーム判定: build + (vite/webpack/rollup 依存 or index.html)
    $isWebGame = ($scripts -contains "build") -and ((Test-Path "index.html") -or (Test-Path "vite.config.ts") -or (Test-Path "vite.config.js") -or (Test-Path "webpack.config.js"))
    if ($isWebGame) {
        if ($scripts -contains "typecheck") { Invoke-Step "npm run typecheck" { npm run typecheck } }
        if ($scripts -contains "build") { Invoke-Step "npm run build" { npm run build } }
        # bundle size check (dist/ が 5MB 超なら warn)
        if (Test-Path "dist") {
            $size = (Get-ChildItem "dist" -Recurse -File | Measure-Object -Property Length -Sum).Sum
            if ($size -gt 5MB) {
                Invoke-Skipped "bundle size" "dist/ が $([math]::Round($size/1MB,1)) MB（5MB 超）"
            } else {
                Write-Host "[info] bundle size OK ($([math]::Round($size/1MB,2)) MB)"
            }
        }
        if ($scripts -contains "test:e2e") { Invoke-Step "npm run test:e2e" { npm run test:e2e } }
    }
}
