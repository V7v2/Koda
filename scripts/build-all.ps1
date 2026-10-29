# Koda Cross-Platform Build Script
# Compiles zero-dependency static binaries for Windows, Linux, and macOS
param(
    [string]$OutputDir = "$PSScriptRoot\..\dist\bin"
)

$ErrorActionPreference = "Stop"
$sw = [System.Diagnostics.Stopwatch]::StartNew()

$ResolvedOutputDir = [System.IO.Path]::GetFullPath($OutputDir)
if (-not (Test-Path $ResolvedOutputDir)) {
    New-Item -ItemType Directory -Path $ResolvedOutputDir -Force | Out-Null
}

Write-Host "=================================================" -ForegroundColor Cyan
Write-Host "   KODA UNIFIED MULTI-PLATFORM BUILD SYSTEM      " -ForegroundColor Cyan
Write-Host "   Module: kodadev.in/koda                       " -ForegroundColor Cyan
Write-Host "   Output: $ResolvedOutputDir                    " -ForegroundColor Cyan
Write-Host "=================================================" -ForegroundColor Cyan

$targets = @(
    @{ OS = "windows"; Arch = "amd64"; Output = "koda-windows-amd64.exe" },
    @{ OS = "linux";   Arch = "amd64"; Output = "koda-linux-amd64" },
    @{ OS = "linux";   Arch = "arm64"; Output = "koda-linux-arm64" },
    @{ OS = "darwin";  Arch = "arm64"; Output = "koda-darwin-arm64" }
)

$origEnv = @{
    GOOS = $env:GOOS
    GOARCH = $env:GOARCH
    CGO_ENABLED = $env:CGO_ENABLED
}

$results = @()

try {
    $env:CGO_ENABLED = "0"
    $projectRoot = [System.IO.Path]::GetFullPath("$PSScriptRoot\..")
    
    foreach ($target in $targets) {
        $env:GOOS = $target.OS
        $env:GOARCH = $target.Arch
        $outPath = Join-Path $ResolvedOutputDir $target.Output
        
        Write-Host "Compiling $($target.OS)/$($target.Arch) -> $($target.Output)..." -ForegroundColor Yellow -NoNewline
        
        $buildCmd = "go build -buildvcs=false -trimpath -ldflags=`"-s -w`" -o `"$outPath`" ./cmd/koda"
        Invoke-Expression $buildCmd
        
        if (Test-Path $outPath) {
            $item = Get-Item $outPath
            $hash = (Get-FileHash -Path $outPath -Algorithm SHA256).Hash
            $results += [PSCustomObject]@{
                Platform = "$($target.OS)/$($target.Arch)"
                File = $target.Output
                SizeBytes = $item.Length
                SizeMB = [math]::Round($item.Length / 1MB, 2)
                SHA256 = $hash
            }
            Write-Host " [DONE: $([math]::Round($item.Length / 1MB, 2)) MB]" -ForegroundColor Green
        } else {
            Write-Host " [FAILED]" -ForegroundColor Red
            throw "Compilation failed for $($target.OS)/$($target.Arch)"
        }
    }
} finally {
    $env:GOOS = $origEnv.GOOS
    $env:GOARCH = $origEnv.GOARCH
    $env:CGO_ENABLED = $origEnv.CGO_ENABLED
}

$sw.Stop()
Write-Host "`nCompilation complete in $($sw.Elapsed.TotalSeconds.ToString('F1'))s" -ForegroundColor Cyan
Write-Host "-------------------------------------------------"
$results | Format-Table -Property Platform, File, SizeMB, SHA256 -AutoSize
