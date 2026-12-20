# Node.js (package.json)
if (Test-Path "package.json") {
    $pkg = Get-Content "package.json" -Raw | ConvertFrom-Json -ErrorAction SilentlyContinue
    $scripts = @()
    if ($pkg -and $pkg.scripts) { $scripts = @($pkg.scripts.PSObject.Properties.Name) }

    $useBun = ((Test-Path "bun.lockb") -or (Test-Path "bunfig.toml")) -and (Test-CommandExists "bun")
    if ($useBun) {
        Invoke-Step "bun test" { bun test }
        if (Test-CommandExists "bunx") {
            Invoke-Step "bunx tsc --noEmit" { bunx tsc --noEmit }
        } else {
            Invoke-Skipped "bunx tsc --noEmit" "bunx が PATH にない"
        }
    } else {
        if ($scripts -contains "lint") {
            Invoke-Step "npm run lint" { npm run lint }
        } elseif ((Test-Path "biome.json") -and (Test-CommandExists "biome")) {
            Invoke-Step "biome check" { biome check . }
        } else {
            Invoke-Skipped "npm run lint" "lint スクリプトも biome もない"
        }
        if ($scripts -contains "test") {
            $env:CI = "true"
            Invoke-Step "npm run test" { npm run test }
        } else {
            Invoke-Skipped "npm run test" "test スクリプトがない"
        }
    }
}
