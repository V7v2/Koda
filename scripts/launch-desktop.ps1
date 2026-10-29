# Koda Desktop App Launcher
# Launches the daemon and opens Koda in a dedicated desktop application window
param(
    [int]$Port = 8420,
    [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$appUrl = "http://127.0.0.1:$Port"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   KODA DESKTOP APP LAUNCHER              " -ForegroundColor Cyan
Write-Host "   URL: $appUrl                           " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. Check if server is already running
$running = $false
try {
    $resp = Invoke-RestMethod -Uri "$appUrl/api/v1/bootstrap" -Method Get -TimeoutSec 2 -ErrorAction SilentlyContinue
    if ($resp -and $resp.runtime) {
        $running = $true
        Write-Host "Koda daemon is already running on port $Port." -ForegroundColor Green
    }
} catch {
    $running = $false
}

# 2. If not running, start local binary or go run
if (-not $running) {
    $binPath = "$PSScriptRoot\..\dist\bin\koda-windows-amd64.exe"
    if (Test-Path $binPath) {
        Write-Host "Starting Koda daemon binary ($binPath)..." -ForegroundColor Yellow
        Start-Process -FilePath $binPath -WindowStyle Hidden
    } else {
        Write-Host "Starting Koda daemon via go run ./cmd/koda..." -ForegroundColor Yellow
        Start-Process -FilePath "go" -ArgumentList "run ./cmd/koda" -WindowStyle Hidden
    }

    # Wait for daemon to respond (up to 10 seconds)
    $attempts = 0
    while ($attempts -lt 20) {
        Start-Sleep -Milliseconds 500
        $attempts++
        try {
            $resp = Invoke-RestMethod -Uri "$appUrl/api/v1/bootstrap" -Method Get -TimeoutSec 2 -ErrorAction SilentlyContinue
            if ($resp -and $resp.runtime) {
                $running = $true
                Write-Host "Koda daemon online!" -ForegroundColor Green
                break
            }
        } catch {}
    }

    if (-not $running) {
        Write-Host "Warning: Daemon did not respond within 10 seconds. Check logs." -ForegroundColor Red
    }
}

if ($NoBrowser) {
    Write-Host "Browser launch suppressed (-NoBrowser specified)."
    return
}

# 3. Launch in standalone app window using Chrome or Edge
$chromePath = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
$chromePathX86 = "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
$edgePath = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$edgePath64 = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"

if (Test-Path $chromePath) {
    Write-Host "Launching in Google Chrome App Mode..." -ForegroundColor Cyan
    Start-Process -FilePath $chromePath -ArgumentList "--app=$appUrl", "--window-size=1400,900"
} elseif (Test-Path $chromePathX86) {
    Write-Host "Launching in Google Chrome App Mode..." -ForegroundColor Cyan
    Start-Process -FilePath $chromePathX86 -ArgumentList "--app=$appUrl", "--window-size=1400,900"
} elseif (Test-Path $edgePath) {
    Write-Host "Launching in Microsoft Edge App Mode..." -ForegroundColor Cyan
    Start-Process -FilePath $edgePath -ArgumentList "--app=$appUrl", "--window-size=1400,900"
} elseif (Test-Path $edgePath64) {
    Write-Host "Launching in Microsoft Edge App Mode..." -ForegroundColor Cyan
    Start-Process -FilePath $edgePath64 -ArgumentList "--app=$appUrl", "--window-size=1400,900"
} else {
    Write-Host "Opening in default system browser..." -ForegroundColor Cyan
    Start-Process $appUrl
}
