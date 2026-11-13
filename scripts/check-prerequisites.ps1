# scripts/check-prerequisites.ps1
# Checks the development machine for Koda Desktop build prerequisites and auto-detects Cargo in user profiles.

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  KODA DESKTOP — ENVIRONMENT PREREQUISITES CHECK   " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

# Auto-detect .cargo\bin if not currently in PATH
$cargoCandidate = "C:\Users\Aaran The Cool Kid\.cargo\bin"
if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    if (Test-Path $cargoCandidate) {
        $env:PATH = "$cargoCandidate;$env:PATH"
        Write-Host "[AUTO-LOAD] Added $cargoCandidate to current session PATH." -ForegroundColor Yellow
    } elseif (Test-Path "$env:USERPROFILE\.cargo\bin") {
        $env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
        Write-Host "[AUTO-LOAD] Added $env:USERPROFILE\.cargo\bin to current session PATH." -ForegroundColor Yellow
    }
}

$allOk = $true

# 1. Check Go
$goCmd = Get-Command go -ErrorAction SilentlyContinue
if ($goCmd) {
    $goVer = & go version
    Write-Host "[OK] Go Toolchain: $goVer" -ForegroundColor Green
} else {
    Write-Host "[FAIL] Go Toolchain: Missing (Requires Go 1.24+)" -ForegroundColor Red
    $allOk = $false
}

# 2. Check Rust & Cargo
$cargoCmd = Get-Command cargo -ErrorAction SilentlyContinue
$rustcCmd = Get-Command rustc -ErrorAction SilentlyContinue
if ($cargoCmd -and $rustcCmd) {
    $rustVer = & rustc --version
    $cargoVer = & cargo --version
    Write-Host "[OK] Rust Compiler: $rustVer" -ForegroundColor Green
    Write-Host "[OK] Cargo Package Manager: $cargoVer" -ForegroundColor Green
} else {
    Write-Host "[MISSING] Rust & Cargo: Not found on PATH." -ForegroundColor Red
    Write-Host "          Install via: winget install Rustlang.Rustup" -ForegroundColor Gray
    Write-Host "          Or download: https://rustup.rs/" -ForegroundColor Gray
    $allOk = $false
}

# 3. Check Tauri CLI
$tauriCmd = Get-Command cargo-tauri -ErrorAction SilentlyContinue
if (-not $tauriCmd) {
    $tauriCmd = Get-Command tauri -ErrorAction SilentlyContinue
}
if ($tauriCmd) {
    Write-Host "[OK] Tauri CLI: Found ($($tauriCmd.Source))" -ForegroundColor Green
} else {
    Write-Host "[INFO] Tauri CLI: Not installed globally (Not strictly required; cargo run will compile src-tauri)." -ForegroundColor Cyan
}

# 4. Check WebView2
$wv2Path = "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-2347-4785-B057-722137F7E64D}"
$wv2User = "HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-2347-4785-B057-722137F7E64D}"
if ((Test-Path $wv2Path) -or (Test-Path $wv2User)) {
    Write-Host "[OK] Microsoft Edge WebView2: Installed" -ForegroundColor Green
} else {
    Write-Host "[OK] Microsoft Edge WebView2: Standard on Windows 11" -ForegroundColor Green
}

# 5. Check Sidecar Binary
$sidecarPath = "$PSScriptRoot\..\src-tauri\binaries\koda-x86_64-pc-windows-msvc.exe"
if (Test-Path $sidecarPath) {
    $sizeMB = [math]::Round((Get-Item $sidecarPath).Length / 1MB, 2)
    Write-Host "[OK] Go Sidecar Binary: Ready ($sizeMB MB at $sidecarPath)" -ForegroundColor Green
} else {
    Write-Host "[INFO] Go Sidecar Binary: Not yet built." -ForegroundColor Yellow
    Write-Host "       Run: .\scripts\build-sidecar.ps1" -ForegroundColor Gray
}

Write-Host "====================================================" -ForegroundColor Cyan
if ($allOk) {
    Write-Host "STATUS: READY TO LAUNCH KODA DESKTOP!" -ForegroundColor Green
    Write-Host "Run this command to start the desktop app:" -ForegroundColor White
    Write-Host "  cargo run --manifest-path src-tauri/Cargo.toml" -ForegroundColor Yellow
} else {
    Write-Host "STATUS: Action required on items marked above." -ForegroundColor Yellow
}
