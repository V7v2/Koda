param(
    [string]$ImageTag = "koda-mission-013",
    [int]$HostPort = 18440
)

$ErrorActionPreference = "Stop"
$netName = "koda-rehearsal-net-013"
$pgName = "koda-rehearsal-pg-013"
$appName = "koda-rehearsal-app-013"
$pgVol = "koda-rehearsal-pgvol-013"
$appVol = "koda-rehearsal-appvol-013"

function Invoke-Cleanup {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    docker rm -f $appName 2>$null | Out-Null
    docker rm -f $pgName 2>$null | Out-Null
    docker volume rm -f $pgVol $appVol 2>$null | Out-Null
    docker network rm $netName 2>$null | Out-Null
    $ErrorActionPreference = $prev
}

function Invoke-NativeAllowFail {
    param([scriptblock]$Cmd)
    $prev = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    $out = (& $Cmd 2>&1 | Out-String)
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    return @{ Code = $code; Output = $out }
}

function Invoke-HttpStatus {
    param([string]$Uri, [string]$Method = "GET", [hashtable]$Headers = @{}, [string]$Body = "")
    try {
        $params = @{ Uri = $Uri; Method = $Method; Headers = $Headers; UseBasicParsing = $true; TimeoutSec = 5 }
        if ($Body -ne "") {
            $params.ContentType = "application/json"
            $params.Body = $Body
        }
        $resp = Invoke-WebRequest @params
        return @{ Code = [int]$resp.StatusCode; Body = $resp.Content }
    } catch {
        if ($_.Exception.Response) {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $txt = $reader.ReadToEnd()
            return @{ Code = [int]$_.Exception.Response.StatusCode; Body = $txt }
        }
        return @{ Code = 0; Body = $_.Exception.Message }
    }
}

try {
    Invoke-Cleanup

    Write-Output "[1/9] Verifying image security properties (non-root user, no .env embedded)..."
    $imgUser = (docker inspect --format '{{.Config.User}}' $ImageTag).Trim()
    if ($imgUser -ne "koda:koda") { throw "Expected non-root image user koda:koda, got '$imgUser'" }
    $envInImg = (docker run --rm --entrypoint sh $ImageTag -c "ls -la /app | grep -E '\.env' || true") | Out-String
    if ($envInImg.Trim() -ne "") { throw "Embedded .env file found in image: $envInImg" }

    docker network create $netName | Out-Null
    docker volume create $pgVol | Out-Null
    docker volume create $appVol | Out-Null

    Write-Output "[2/9] Starting isolated PostgreSQL container..."
    docker run -d --name $pgName --network $netName -v "${pgVol}:/var/lib/postgresql/data" `
        -e POSTGRES_USER=koda_staging -e POSTGRES_PASSWORD=koda_staging_pass -e POSTGRES_DB=koda_staging `
        postgres:16-alpine | Out-Null

    for ($i = 0; $i -lt 30; $i++) {
        docker exec $pgName pg_isready -U koda_staging -d koda_staging 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 1
    }
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL failed to become ready" }

    $dbUrl = "postgres://koda_staging:koda_staging_pass@${pgName}:5432/koda_staging?sslmode=disable"
    $badDbUrl = "postgres://koda_staging:wrong_pass@${pgName}:5432/koda_staging?sslmode=disable"

    Write-Output "[3/9] Verifying fail-closed startup on empty unmigrated DB and invalid DB credentials..."
    $emptyFail = Invoke-NativeAllowFail { docker run --rm --network $netName -e ENV=production -e PORT=8080 -e DATABASE_URL=$dbUrl $ImageTag }
    if ($emptyFail.Code -eq 0) { throw "Expected production startup against unmigrated DB to fail closed!" }
    $badCredFail = Invoke-NativeAllowFail { docker run --rm --network $netName -e ENV=production -e PORT=8080 -e DATABASE_URL=$badDbUrl $ImageTag }
    if ($badCredFail.Code -eq 0) { throw "Expected startup with bad DB credentials to fail closed!" }

    Write-Output "[4/9] Running koda -migrate (run #1) and verifying idempotent rerun (run #2)..."
    $migOut1 = (docker run --rm --network $netName -e DATABASE_URL=$dbUrl $ImageTag -migrate) | Out-String
    if ($LASTEXITCODE -ne 0 -or ($migOut1 -notmatch "10 newly applied")) { throw "Migration run #1 failed: $migOut1" }
    $migCount = (docker exec $pgName psql -U koda_staging -d koda_staging -t -A -c "SELECT COUNT(*) FROM schema_migrations;").Trim()
    if ($migCount -ne "10") { throw "Expected 10 tracked migrations, got $migCount" }
    $migOut2 = (docker run --rm --network $netName -e DATABASE_URL=$dbUrl $ImageTag -migrate) | Out-String
    if ($LASTEXITCODE -ne 0 -or ($migOut2 -notmatch "0 newly applied")) { throw "Idempotent rerun failed: $migOut2" }

    Write-Output "[5/9] Seeding clearly labelled non-live test FX snapshot & fee rule fixture..."
    docker exec $pgName psql -v ON_ERROR_STOP=1 -U koda_staging -d koda_staging -c "INSERT INTO fx_snapshots (id, snapshot_version, source_currency, destination_currency, base_rate_micro_paise_per_usd, spread_bps, effective_rate_micro_paise_usd, rate_source, is_live_quote, is_env_override, active, rounding_method, observed_at, effective_at, expires_at) VALUES ('fx_reh_1', 'fx-rehearsal-v1', 'USD', 'INR', 8600000, 0, 8600000, 'test_fixture_non_live', FALSE, FALSE, TRUE, 'CEIL_MICRO_PAISE', NOW(), NOW() - INTERVAL '5 minutes', NOW() + INTERVAL '24 hours');" | Out-Null
    docker exec $pgName psql -v ON_ERROR_STOP=1 -U koda_staging -d koda_staging -c "INSERT INTO fee_rules (rule_version, provider, payment_method, pg_fee_bps, pg_flat_paise, tax_bps, fx_surcharge_bps, koda_service_fee_bps, koda_service_fee_flat, min_amount_paise, max_amount_paise, disclosed_label, is_test_schedule, verified_schedule, active, effective_from) VALUES ('reh-sim-v1', 'simulated', 'simulated_test', 0, 0, 0, 0, 0, 0, 100, 1000000, 'Rehearsal Test Schedule', TRUE, FALSE, TRUE, NOW() - INTERVAL '5 minutes');" | Out-Null

    Write-Output "[6/9] Starting production-mode container (verifying AutoMigrate=false & simulated blocked)..."
    docker run -d --name $appName --network $netName -v "${appVol}:/app/.koda/data" -p "127.0.0.1:${HostPort}:8080" `
        -e ENV=production -e PORT=8080 -e KODA_HOST=0.0.0.0 `
        -e ENABLE_SIMULATED_PAYMENTS=true -e ALLOWED_HOSTS=127.0.0.1,localhost `
        -e DATABASE_URL=$dbUrl -e KODA_OPERATOR_TOKEN=reh_op_token_123 $ImageTag | Out-Null

    $readyProd = $null
    for ($i = 0; $i -lt 25; $i++) {
        try {
            $readyProd = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/readyz" -Method Get -TimeoutSec 2
            if ($readyProd.status -eq "ready") { break }
        } catch { Start-Sleep -Milliseconds 300 }
    }
    if (-not $readyProd -or -not $readyProd.database) { throw "Production-mode container failed readiness" }
    $opHdr = @{ "X-Koda-Session-Token" = "reh_op_token_123" }
    $simProdQuote = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/api/v1/payments/quotes" -Method "POST" -Headers $opHdr -Body '{"requestedAmountPaise":19900,"provider":"simulated"}'
    $simProdJson = $simProdQuote.Body | ConvertFrom-Json
    if ($simProdJson.available -ne $false) { throw "Expected simulated quote unavailable in ENV=production! Got: $($simProdQuote.Body)" }
    docker stop -t 10 $appName | Out-Null
    $stopExit = docker inspect --format '{{.State.ExitCode}}' $appName
    docker rm -f $appName | Out-Null
    Write-Output "Production-mode graceful SIGTERM exitCode=$stopExit (simulatedBlocked=true)"

    Write-Output "[7/9] Starting staging-mode container (KODA_AUTO_MIGRATE=false), testing security & persistence across restart..."
    docker run -d --name $appName --network $netName -v "${appVol}:/app/.koda/data" -p "127.0.0.1:${HostPort}:8080" `
        -e ENV=staging -e PORT=8080 -e KODA_HOST=0.0.0.0 -e KODA_AUTO_MIGRATE=false `
        -e ENABLE_SIMULATED_PAYMENTS=true -e ALLOWED_HOSTS=127.0.0.1,localhost `
        -e DATABASE_URL=$dbUrl -e KODA_OPERATOR_TOKEN=reh_op_token_123 $ImageTag | Out-Null

    $ready = $null
    for ($i = 0; $i -lt 25; $i++) {
        try {
            $ready = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/readyz" -Method Get -TimeoutSec 2
            if ($ready.status -eq "ready") { break }
        } catch { Start-Sleep -Milliseconds 300 }
    }
    if (-not $ready -or -not $ready.database) { throw "Staging container readiness failed" }

    # Security checks: redacted bootstrap, 401 unauth wallet, 403 bad Origin
    $boot = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/api/v1/bootstrap" -Method Get
    if ($boot.sessionToken -and $boot.sessionToken -ne "") { throw "Hosted bootstrap leaked sessionToken!" }
    $unauthWal = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/api/v1/wallet/summary"
    if ($unauthWal.Code -ne 401) { throw "Expected 401 for unauthenticated wallet summary, got $($unauthWal.Code)" }
    $badOrigin = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/api/v1/health" -Headers @{ "Origin" = "http://evil.attacker.example" }
    if ($badOrigin.Code -ne 403) { throw "Expected 403 for untrusted Origin, got $($badOrigin.Code)" }

    # Authenticated FX hydration + wallet + quote creation -> restart container -> verify survival
    $sum1 = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/api/v1/wallet/summary" -Method Get -Headers $opHdr
    if ($sum1.fxSnapshot.id -ne "fx_reh_1") { throw "FX snapshot fx_reh_1 did not hydrate from PostgreSQL" }
    $qCreate = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/api/v1/payments/quotes" -Method Post -Headers $opHdr -ContentType "application/json" -Body '{"requestedAmountPaise":19900,"provider":"simulated","feeBearerMode":"ADDED_ON_TOP"}'

    docker stop -t 10 $appName | Out-Null
    $logsBefore = (docker logs $appName 2>&1) | Out-String
    if ($logsBefore -notmatch "Koda workspace daemon stopped cleanly") { throw "Missing graceful shutdown log line" }

    docker start $appName | Out-Null
    for ($i = 0; $i -lt 25; $i++) {
        try {
            $ready2 = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/readyz" -Method Get -TimeoutSec 2
            if ($ready2.status -eq "ready") { break }
        } catch { Start-Sleep -Milliseconds 300 }
    }
    $qAfter = Invoke-RestMethod -Uri "http://127.0.0.1:${HostPort}/api/v1/payments/quotes/$($qCreate.quoteId)" -Method Get -Headers $opHdr
    if ($qAfter.quoteId -ne $qCreate.quoteId -or $qAfter.aiAllocationMicroPaise -ne 19900000) { throw "Quote did not survive container restart" }

    Write-Output "[8/9] Verifying Railway probe Host scoping, DB outage -> auto-recovery, and backup/restore..."
    $wgetRes = Invoke-NativeAllowFail { docker exec $appName wget --no-verbose --tries=1 --spider http://127.0.0.1:8080/healthz }
    if ($wgetRes.Code -ne 0) { throw "In-container wget healthcheck failed: $($wgetRes.Output)" }

    # Railway healthcheck.railway.app host must work ONLY on /healthz and /readyz, NEVER on API routes
    $rwHealth = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/healthz" -Headers @{ "Host" = "healthcheck.railway.app" }
    if ($rwHealth.Code -ne 200) { throw "Expected 200 for Host=healthcheck.railway.app on /healthz, got $($rwHealth.Code)" }
    $rwApiBlock = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/api/v1/bootstrap" -Headers @{ "Host" = "healthcheck.railway.app" }
    if ($rwApiBlock.Code -ne 403) { throw "Expected 403 INVALID_HOST for Host=healthcheck.railway.app on API route, got $($rwApiBlock.Code)" }

    # Verify DB backup + restore into clean disposable database preserves quotes, FX snapshot, & 9 schema_migrations
    docker exec $pgName pg_dump -U koda_staging -d koda_staging -Fc -f /tmp/koda_rehearsal.dump | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pg_dump inside rehearsal container failed" }
    docker exec $pgName psql -v ON_ERROR_STOP=1 -U koda_staging -d koda_staging -c "CREATE DATABASE koda_restore_test;" | Out-Null
    docker exec $pgName pg_restore --no-owner --no-privileges -U koda_staging -d koda_restore_test /tmp/koda_rehearsal.dump | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "pg_restore into koda_restore_test failed" }
    $restoredMigCount = (docker exec $pgName psql -U koda_staging -d koda_restore_test -t -A -c "SELECT COUNT(*) FROM schema_migrations;").Trim()
    $restoredQuoteCount = (docker exec $pgName psql -U koda_staging -d koda_restore_test -t -A -c "SELECT COUNT(*) FROM checkout_quotes WHERE id = '$($qCreate.quoteId)';").Trim()
    if ($restoredMigCount -ne "10" -or $restoredQuoteCount -ne "1") {
        throw "Backup/restore verification failed: migrations=$restoredMigCount quoteCount=$restoredQuoteCount"
    }
    $restoreDbUrl = "postgres://koda_staging:koda_staging_pass@${pgName}:5432/koda_restore_test?sslmode=disable"
    $migRestoredOut = (docker run --rm --network $netName -e DATABASE_URL=$restoreDbUrl $ImageTag -migrate) | Out-String
    if ($LASTEXITCODE -ne 0 -or ($migRestoredOut -notmatch "0 newly applied")) {
        throw "Expected koda -migrate on restored DB to report 0 newly applied, got: $migRestoredOut"
    }

    # Verify PostgreSQL outage -> 503 readiness, followed by PostgreSQL restart -> automatic 200 readiness recovery
    docker stop $pgName | Out-Null
    $outageReady = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/readyz"
    $outageHealth = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/healthz"
    if ($outageReady.Code -ne 503 -or $outageHealth.Code -ne 200) {
        throw "Expected /readyz=503 and /healthz=200 during DB outage, got readyz=$($outageReady.Code) healthz=$($outageHealth.Code)"
    }
    docker start $pgName | Out-Null
    for ($i = 0; $i -lt 30; $i++) {
        docker exec $pgName pg_isready -U koda_staging -d koda_staging 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 1
    }
    $recoveredReady = Invoke-HttpStatus -Uri "http://127.0.0.1:${HostPort}/readyz"
    if ($recoveredReady.Code -ne 200) {
        throw "Expected /readyz=200 after PostgreSQL restart without restarting Koda app, got $($recoveredReady.Code)"
    }

    Write-Output "[9/9] REHEARSAL_PASSED quoteId=$($qCreate.quoteId) fxId=$($sum1.fxSnapshot.id) prodSigtermExit=$stopExit outageReady=$($outageReady.Code) recoveredReady=$($recoveredReady.Code) restoredQuotes=$restoredQuoteCount"
} finally {
    Invoke-Cleanup
}
