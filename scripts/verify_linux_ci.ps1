param(
    [string]$PostgresImage = "postgres:16-alpine",
    [string]$GoImage = "golang:1.24-bookworm"
)

$ErrorActionPreference = "Stop"
$netName = "koda-linux-ci-net-014"
$pgName = "koda-linux-ci-pg-014"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$stageDir = Join-Path $env:TEMP ("koda-linux-ci-src-" + [guid]::NewGuid().ToString("N").Substring(0, 8))

function Invoke-Cleanup {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    docker rm -f $pgName 2>$null | Out-Null
    docker network rm $netName 2>$null | Out-Null
    if (Test-Path $stageDir) {
        Remove-Item -Path $stageDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    $ErrorActionPreference = $prev
}

try {
    Invoke-Cleanup

    Write-Output "[1/5] Staging Go module & embedded assets only (excluding .git, node_modules, Serby)..."
    New-Item -ItemType Directory -Path $stageDir -Force | Out-Null
    Copy-Item -Path (Join-Path $repoRoot "go.mod") -Destination $stageDir
    Copy-Item -Path (Join-Path $repoRoot "go.sum") -Destination $stageDir
    foreach ($dir in @("cmd", "internal", "migrations", "web")) {
        Copy-Item -Path (Join-Path $repoRoot $dir) -Destination $stageDir -Recurse -Force
    }

    Write-Output "[2/5] Starting isolated PostgreSQL container ($PostgresImage)..."
    docker network create $netName | Out-Null
    docker run -d --name $pgName --network $netName `
        -e POSTGRES_USER=koda_ci `
        -e POSTGRES_PASSWORD=koda_ci_password `
        -e POSTGRES_DB=koda_ci `
        $PostgresImage | Out-Null

    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        docker exec $pgName pg_isready -U koda_ci -d koda_ci 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Seconds 1
    }
    if (-not $ready) { throw "PostgreSQL container failed to become ready within 30s" }

    Write-Output "[3/5] Running Linux go vet, PostgreSQL tests, race detector, and build in $GoImage..."
    $linuxScript = @'
#!/usr/bin/env bash
set -euo pipefail
cd /work
export HOME=/tmp
echo "=== LINUX STAGE 1: go vet ./... ==="
go vet ./...
echo "=== LINUX STAGE 2: go test -count=1 ./... (with PostgreSQL) ==="
go test -count=1 ./...
echo "=== LINUX STAGE 3: TestPG_ verbose ==="
go test -v -count=1 ./internal/auth/... -run TestPG_
go test -v -count=1 ./internal/billing/... -run TestPG_
go test -v -count=1 ./internal/server/... -run TestPG_
echo "=== LINUX STAGE 4: CGO_ENABLED=1 go test -race -count=1 ./... ==="
CGO_ENABLED=1 go test -race -count=1 ./...
echo "=== LINUX STAGE 5: go build ./... ==="
go build ./...
echo "LINUX_CI_PASSED=true"
'@
    $linuxScript = $linuxScript -replace "`r`n", "`n"
    $ciScriptPath = Join-Path $stageDir ".ci_run.sh"
    [System.IO.File]::WriteAllText($ciScriptPath, $linuxScript, (New-Object System.Text.UTF8Encoding($false)))

    $stageVolume = "${stageDir}:/work:ro"
    docker run --rm --network $netName `
        -v $stageVolume `
        -e CGO_ENABLED=1 `
        -e KODA_TEST_POSTGRES_URL="postgres://koda_ci:koda_ci_password@${pgName}:5432/koda_ci?sslmode=disable" `
        $GoImage bash /work/.ci_run.sh
    $exitCode = $LASTEXITCODE
    Write-Output "LINUX_CI_EXIT=$exitCode"
    if ($exitCode -ne 0) { exit $exitCode }
} finally {
    Write-Output "[5/5] Cleaning up temporary Linux CI container, network, and stage dir..."
    Invoke-Cleanup
}
