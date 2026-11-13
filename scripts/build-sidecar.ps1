# scripts/build-sidecar.ps1
# Builds the Koda Go daemon into the required Tauri 2 sidecar binary for Windows x86_64.

[CmdletBinding()]
param(
    [string]$TargetTriple = "x86_64-pc-windows-msvc",
    [string]$OutputDir = ""
)

$ErrorActionPreference = "Stop"

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  KODA DESKTOP — GO SIDECAR BUILD PROCESSOR        " -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan

# 1. Verify Go toolchain
$goVersion = & go version 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Error "Go toolchain not found on PATH. Please ensure Go 1.24+ is installed."
    exit 1
}
Write-Host "[1/4] Found Go toolchain: $goVersion" -ForegroundColor Green

# 2. Resolve paths
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $scriptDir) { $scriptDir = (Get-Location).Path }
$rootDir = (Resolve-Path "$scriptDir\..").Path
$cmdDir = Join-Path $rootDir "cmd\koda"

if (-not (Test-Path $cmdDir)) {
    Write-Error "Go entry point not found at $cmdDir"
    exit 1
}

if (-not $OutputDir) {
    $OutputDir = Join-Path $rootDir "src-tauri\binaries"
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
    Write-Host "[2/4] Created sidecar output directory: $OutputDir" -ForegroundColor Yellow
} else {
    Write-Host "[2/4] Output directory ready: $OutputDir" -ForegroundColor Green
}

# 3. Compile Go binary with CGO disabled for zero-dependency portability
$binaryName = "koda-$TargetTriple.exe"
$targetPath = Join-Path $OutputDir $binaryName

Write-Host "[3/4] Compiling Go sidecar ($cmdDir -> $targetPath)..." -ForegroundColor Yellow

$env:GOOS = "windows"
$env:GOARCH = "amd64"
$env:CGO_ENABLED = "0"

& go build -trimpath -ldflags="-s -w" -o $targetPath $cmdDir
if ($LASTEXITCODE -ne 0) {
    Write-Error "Go sidecar build failed with exit code $LASTEXITCODE"
    exit 1
}

# Also provide GNU triple mirror for development toolchains
$gnuPath = Join-Path $OutputDir "koda-x86_64-pc-windows-gnu.exe"
Copy-Item -Path $targetPath -Destination $gnuPath -Force

# 4. Verification
if (Test-Path $targetPath) {
    $fileInfo = Get-Item $targetPath
    $sizeMB = [math]::Round($fileInfo.Length / 1MB, 2)
    Write-Host "[4/4] Sidecar built successfully!" -ForegroundColor Green
    Write-Host "      Artifact: $targetPath" -ForegroundColor Gray
    Write-Host "      File Size: $sizeMB MB" -ForegroundColor Gray
    Write-Host "====================================================" -ForegroundColor Cyan
} else {
    Write-Error "Build completed without error but binary was not found at $targetPath"
    exit 1
}
