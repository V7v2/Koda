$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$backupDir = "C:\Users\Aaran The Cool Kid\AppData\Local\Temp\koda_backups"
if (-not (Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
}

$ts = Get-Date -Format "yyyyMMdd-HHmmss"
$zipPath = Join-Path $backupDir "koda-source-omnirouter-baseline-$ts.zip"

$excludeList = @(".git", ".koda", ".koda-cache", "dist", "bin")
$items = Get-ChildItem -Path "$PSScriptRoot\.." | Where-Object {
    $excludeList -notcontains $_.Name -and $_.Extension -ne ".exe"
} | Select-Object -ExpandProperty FullName

Compress-Archive -Path $items -DestinationPath $zipPath -CompressionLevel Optimal

if (Test-Path $zipPath) {
    $item = Get-Item $zipPath
    $hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash
    Write-Host "Backup created: $zipPath"
    Write-Host "Size: $($item.Length) bytes"
    Write-Host "SHA256: $hash"
} else {
    throw "Failed to create backup archive."
}
