# 出典: ストーリー制作基盤・ハーネス還流 (2026-10-12)。先頭コメントのtypo修正のみ。
<#
.SYNOPSIS
   story - Start Review UI application
.DESCRIPTION
   Starts the review-ui server (port 3000) and automatically opens http://127.0.0.1:3000 in default browser.
.PARAMETER Port
   Server port number (default: 3000)
.PARAMETER NoBrowser
   Do not launch browser
.PARAMETER Build
   Rebuild packages before starting
.PARAMETER Detach
   Start server in a new window
#>
param(
    [int]$Port = 3000,
    [switch]$NoBrowser,
    [switch]$Build,
    [switch]$Detach
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$ScriptPath = $MyInvocation.MyCommand.Path

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js was not found. Please install Node.js."
    exit 1
}

function Test-PortListening {
    param([string]$HostName = "127.0.0.1", [int]$PortNumber = 3000)
    try {
        $client = [System.Net.Sockets.TcpClient]::new()
        $asyncResult = $client.BeginConnect($HostName, $PortNumber, $null, $null)
        $success = $asyncResult.AsyncWaitHandle.WaitOne(300, $false)
        if ($success) {
            $client.EndConnect($asyncResult)
            $client.Close()
            return $true
        }
        $client.Close()
        return $false
    } catch {
        return $false
    }
}

$reviewUiMain = Join-Path $RepoRoot "story-platform/packages/review-ui/dist/main.js"
if ($Build -or (-not (Test-Path $reviewUiMain))) {
    Write-Host "Building review-ui..." -ForegroundColor Cyan
    Push-Location $RepoRoot
    try {
        npm run build --prefix story-platform
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Build failed."
            exit 1
        }
    } finally {
        Pop-Location
    }
}

if (Test-PortListening -HostName "127.0.0.1" -PortNumber $Port) {
    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host "  Review UI server is already running on port $Port" -ForegroundColor Cyan
    Write-Host "==========================================================" -ForegroundColor Cyan
    if (-not $NoBrowser) {
        Write-Host "Opening browser: http://127.0.0.1:$Port" -ForegroundColor Green
        Start-Process "http://127.0.0.1:$Port"
    }
    exit 0
}

if ($Detach) {
    Write-Host "Starting Review UI server in a separate window..." -ForegroundColor Green
    $startArgs = @("-ExecutionPolicy", "Bypass", "-NoExit", "-File", $ScriptPath, "-Port", "$Port")
    if ($NoBrowser) {
        $startArgs += "-NoBrowser"
    }
    Start-Process powershell.exe -ArgumentList $startArgs -WorkingDirectory $RepoRoot
    exit 0
}

if (-not $NoBrowser) {
    Start-Job -ScriptBlock {
        param($TargetPort)
        $deadline = [DateTime]::UtcNow.AddSeconds(15)
        while ([DateTime]::UtcNow -lt $deadline) {
            Start-Sleep -Milliseconds 400
            try {
                $c = [System.Net.Sockets.TcpClient]::new()
                $ar = $c.BeginConnect("127.0.0.1", $TargetPort, $null, $null)
                if ($ar.AsyncWaitHandle.WaitOne(300, $false)) {
                    $c.EndConnect($ar)
                    $c.Close()
                    Start-Process "http://127.0.0.1:$TargetPort"
                    break
                }
                $c.Close()
            } catch {}
        }
    } -ArgumentList $Port | Out-Null
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  story - Review UI Server" -ForegroundColor Green
Write-Host "  URL: http://127.0.0.1:$Port" -ForegroundColor White
Write-Host "  Project Dir: $RepoRoot" -ForegroundColor DarkGray
Write-Host "  (Browser will open automatically / Stop: Ctrl+C)" -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

$env:PORT = "$Port"
$env:STORY_PROJECT_DIR = $RepoRoot

Push-Location $RepoRoot
try {
    npm run serve --prefix story-platform
} finally {
    Pop-Location
}
