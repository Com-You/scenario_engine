# Java / Kotlin (Gradle: build.gradle / build.gradle.kts, Maven: pom.xml)
# 利用可能なヘルパー: Invoke-Step, Invoke-Skipped, Test-CommandExists (verify.ps1 で定義済み)

# Gradle プロジェクト判定
$hasGradle = (Test-Path -LiteralPath "build.gradle") -or (Test-Path -LiteralPath "build.gradle.kts")
if ($hasGradle) {
    $isWin = [System.Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT
    $gradleCmd = $null
    if ($isWin -and (Test-Path -LiteralPath "gradlew.bat")) {
        $gradleCmd = ".\gradlew.bat"
    } elseif (Test-Path -LiteralPath "gradlew") {
        $gradleCmd = "./gradlew"
    } elseif (Test-Path -LiteralPath "gradlew.bat") {
        $gradleCmd = ".\gradlew.bat"
    } elseif (Test-CommandExists "gradle") {
        $gradleCmd = "gradle"
    }

    if ($gradleCmd) {
        Invoke-Step "gradle check" { & $gradleCmd check }
    } else {
        Invoke-Skipped "Java/Gradle 検証" "gradle / gradlew が見つからない"
    }
}

# Maven プロジェクト判定
if (Test-Path -LiteralPath "pom.xml") {
    $isWin = [System.Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT
    $mvnCmd = $null
    if ($isWin -and (Test-Path -LiteralPath "mvnw.cmd")) {
        $mvnCmd = ".\mvnw.cmd"
    } elseif (Test-Path -LiteralPath "mvnw") {
        $mvnCmd = "./mvnw"
    } elseif (Test-Path -LiteralPath "mvnw.cmd") {
        $mvnCmd = ".\mvnw.cmd"
    } elseif (Test-CommandExists "mvn") {
        $mvnCmd = "mvn"
    }

    if ($mvnCmd) {
        Invoke-Step "mvn test -B" { & $mvnCmd test -B }
    } else {
        Invoke-Skipped "Java/Maven 検証" "mvn / mvnw が見つからない"
    }
}