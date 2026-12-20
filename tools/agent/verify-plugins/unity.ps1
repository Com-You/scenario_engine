# Unity (ProjectVersion.txt / Assets フォルダ検出)
$unityProject = (Test-Path "ProjectSettings/ProjectVersion.txt") -or (Test-Path "Assets")
if ($unityProject) {
    if ((Test-CommandExists "unity") -or (Test-CommandExists "Unity")) {
        $unityExe = if (Test-CommandExists "unity") { "unity" } else { "Unity" }
        Invoke-Step "Unity editmode tests" { & $unityExe -batchmode -nographics -runTests -testPlatform EditMode -logFile - -quit }
    } else {
        Invoke-Skipped "Unity tests" "Unity editor が PATH にない（Unity Hub から起動してください）"
    }
    # アセット命名規約: Assets 配下の .png/.wav は snake_case を推奨
    $badNames = @(Get-ChildItem -Path "Assets" -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Extension -match '\.(png|jpg|wav|mp3|ogg)$' -and $_.BaseName -notmatch '^[a-z0-9_]+$' })
    if ($badNames.Count -gt 0) {
        Invoke-Skipped "Unity asset naming" "$($badNames.Count) 件の非 snake_case アセット名"
    } else {
        Write-Host "[info] Unity asset naming OK"
    }
}
