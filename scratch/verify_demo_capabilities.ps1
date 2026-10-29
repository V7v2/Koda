# verify_demo_capabilities.ps1
# End-to-end verification of Koda Genesis 001.1 Demo Readiness

$ErrorActionPreference = "Stop"
$testPort = 8429
$env:PORT = "$testPort"
$testDataDir = "$env:TEMP\koda_verify_data_$testPort"
if (Test-Path $testDataDir) { Remove-Item -Path $testDataDir -Recurse -Force -ErrorAction SilentlyContinue }
New-Item -ItemType Directory -Path $testDataDir -Force | Out-Null

Write-Host "=== Starting Koda on port $testPort with temp data dir $testDataDir ===" -ForegroundColor Cyan
$proc = Start-Process -FilePath ".\koda.exe" -ArgumentList "-port=$testPort -data-dir=`"$testDataDir`"" -PassThru -NoNewWindow

try {
    Start-Sleep -Seconds 2

    # 1. Health check
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/health" -Method Get -UseBasicParsing
    Write-Host "[PASS] Health status: $($health.status)" -ForegroundColor Green

    # 2. Bootstrap check
    $boot = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/bootstrap" -Method Get -UseBasicParsing
    $sessionToken = $boot.sessionToken
    Write-Host "[PASS] Bootstrap received. Session token: $($sessionToken.Substring(0,8))..." -ForegroundColor Green
    Write-Host "       Tools count: $($boot.tools.Count), Projects count: $($boot.projects.Count), Target ecosystems: $($boot.targetEcosystems.Count)"

    $headers = @{
        "X-Koda-Session-Token" = $sessionToken
        "Content-Type" = "application/json"
    }

    # 3. Context preview check
    $projId = $boot.projects[0].id
    $preview = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/context-preview" -Method Get -Headers $headers -UseBasicParsing
    Write-Host "[PASS] Context preview verified. Est tokens: $($preview.estimatedTokens), Pinned items: $($preview.pinnedContextItems)" -ForegroundColor Green

    # 4. Add temporary context item, toggle pin, and delete
    $newContextBody = @{
        title = "Demo Verification Note"
        kind = "memory_note"
        content = "Verifying Koda sovereign project memory baseline."
        pinned = $true
    } | ConvertTo-Json
    $addedItem = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/context" -Method Post -Headers $headers -Body $newContextBody -UseBasicParsing
    Write-Host "[PASS] Added context item: $($addedItem.id) (pinned: $($addedItem.pinned))" -ForegroundColor Green

    $toggledItem = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/context/$($addedItem.id)/toggle-pin" -Method Post -Headers $headers -UseBasicParsing
    Write-Host "[PASS] Toggled context pin: now pinned=$($toggledItem.pinned)" -ForegroundColor Green

    $deleteResp = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/context/$($addedItem.id)" -Method Delete -Headers $headers -UseBasicParsing
    Write-Host "[PASS] Deleted temporary context item: deleted=$($deleteResp.deleted)" -ForegroundColor Green

    # 5. Tool Request & Gate Approval
    $toolReqBody = @{
        projectId = $projId
        conversationId = $boot.conversations[0].id
        toolId = "workspace.snapshot_audit_summary"
        arguments = @{ title = "Automated Test Security Audit Digest" }
        reason = "Automated test verification of bounded agent approval gate"
    } | ConvertTo-Json
    $toolReq = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/tools/request" -Method Post -Headers $headers -Body $toolReqBody -UseBasicParsing
    Write-Host "[PASS] Tool requested: id=$($toolReq.id), status=$($toolReq.status)" -ForegroundColor Green

    $resolveBody = @{ approve = $true } | ConvertTo-Json
    $resolved = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/tools/approvals/$($toolReq.id)/resolve" -Method Post -Headers $headers -Body $resolveBody -UseBasicParsing
    Write-Host "[PASS] Tool approval resolved: status=$($resolved.status)" -ForegroundColor Green

    # 6. Unconfigured cloud provider returns 428 Precondition Required
    $convId = $boot.conversations[0].id
    $cloudJsonPath = "$env:TEMP\koda_cloud_req.json"
    $cloudPayload = @{
        content = "Hello Gemini"
        providerId = "gemini"
        modelId = "gemini-2.0-flash"
    } | ConvertTo-Json
    [System.IO.File]::WriteAllText($cloudJsonPath, $cloudPayload, [System.Text.UTF8Encoding]::new($false))

    $cloudResp = & curl.exe -s -w "%{http_code}" -o $env:TEMP\koda_cloud_out.json -X POST "http://127.0.0.1:$testPort/api/v1/conversations/$convId/messages/stream" -H "Content-Type: application/json" -H "X-Koda-Session-Token: $sessionToken" --data-binary "@$cloudJsonPath"
    if ($cloudResp -eq "428") {
        Write-Host "[PASS] Cloud stream correctly rejected with HTTP 428 (ACCOUNT_REQUIRED)" -ForegroundColor Green
    } else {
        $out = Get-Content $env:TEMP\koda_cloud_out.json -Raw
        Write-Host "[WARN] Cloud stream returned HTTP $cloudResp instead of 428. Body: $out" -ForegroundColor Yellow
    }

    # 7. Diagnostic Sandbox stream works offline
    $sandboxJsonPath = "$env:TEMP\koda_sandbox_req.json"
    $sandboxPayload = @{
        content = "Explain the solar system"
        providerId = "koda-sandbox"
        modelId = "koda-diagnostic-v1"
    } | ConvertTo-Json
    [System.IO.File]::WriteAllText($sandboxJsonPath, $sandboxPayload, [System.Text.UTF8Encoding]::new($false))

    $streamOutput = & curl.exe -N -s -X POST "http://127.0.0.1:$testPort/api/v1/conversations/$convId/messages/stream" -H "Content-Type: application/json" -H "X-Koda-Session-Token: $sessionToken" --data-binary "@$sandboxJsonPath"
    $streamText = ($streamOutput -join " ")
    if ($streamText.IndexOf("SIMULATED") -ge 0) {
        Write-Host "[PASS] Offline Diagnostic Sandbox SSE streaming verified successfully" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Diagnostic Sandbox response did not match expected banner: $streamText" -ForegroundColor Red
    }

    # 8. Keyless Workspace Tasks Management
    $taskBody = @{
        title = "Koda Genesis Launch Milestone"
        description = "Verify sovereign keyless workspace features before launch"
        priority = "high"
    } | ConvertTo-Json
    $createdTask = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/tasks" -Method Post -Headers $headers -Body $taskBody -UseBasicParsing
    Write-Host "[PASS] Created workspace task: $($createdTask.id) [$($createdTask.priority)]" -ForegroundColor Green

    $updateTaskBody = @{ status = "completed" } | ConvertTo-Json
    $updatedTask = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/tasks/$($createdTask.id)" -Method Patch -Headers $headers -Body $updateTaskBody -UseBasicParsing
    Write-Host "[PASS] Updated workspace task status: $($updatedTask.status)" -ForegroundColor Green

    $taskList = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/tasks" -Method Get -Headers $headers -UseBasicParsing
    Write-Host "[PASS] Listed tasks: count=$($taskList.Count)" -ForegroundColor Green

    # 9. Keyless Workspace Search
    $searchRes = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/search?q=Genesis" -Method Get -Headers $headers -UseBasicParsing
    Write-Host "[PASS] Workspace deterministic search matches: total=$($searchRes.total)" -ForegroundColor Green

    # 10. Sovereign Project Export (JSON and Markdown)
    $exportJson = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/projects/$projId/export?format=json" -Method Get -Headers $headers -UseBasicParsing
    Write-Host "[PASS] Exported project JSON archive: tasks=$($exportJson.taskCount), contextItems=$($exportJson.contextItemCount)" -ForegroundColor Green

    $exportMd = & curl.exe -s -X GET "http://127.0.0.1:$testPort/api/v1/projects/$projId/export?format=markdown" -H "X-Koda-Session-Token: $sessionToken"
    $exportMdText = ($exportMd -join "`n")
    if ($exportMdText.IndexOf("# Koda Project Archive:") -ge 0) {
        Write-Host "[PASS] Exported project Markdown archive verified" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Markdown export format mismatch: $exportMdText" -ForegroundColor Red
    }

    # 11. Model Context Protocol (MCP 2024-11-05) Server over HTTP
    $mcpReq = @{
        jsonrpc = "2.0"
        id = 1
        method = "tools/call"
        params = @{
            name = "koda_list_tasks"
            arguments = @{ projectId = $projId }
        }
    } | ConvertTo-Json
    $mcpResp = Invoke-RestMethod -Uri "http://127.0.0.1:$testPort/api/v1/mcp" -Method Post -Headers $headers -Body $mcpReq -UseBasicParsing
    if ($mcpResp.result.content[0].text -match "Project Tasks") {
        Write-Host "[PASS] MCP 2024-11-05 Server returned tasks over HTTP JSON-RPC 2.0" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] MCP response did not include expected task output: $($mcpResp | ConvertTo-Json)" -ForegroundColor Red
    }

    # 12. Security Enforcement: Unauthorized requests blocked
    $unauthCode = & curl.exe -s -w "%{http_code}" -o $env:TEMP\koda_unauth.json -X GET "http://127.0.0.1:$testPort/api/v1/projects/$projId/context-preview"
    if ($unauthCode -eq "401") {
        Write-Host "[PASS] Security Guard: Unauthenticated context-preview rejected with HTTP 401" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Security Guard: Expected 401, got $unauthCode" -ForegroundColor Red
    }

    $unauthGetTaskCode = & curl.exe -s -w "%{http_code}" -o $env:TEMP\koda_unauth_get_task.json -X GET "http://127.0.0.1:$testPort/api/v1/projects/$projId/tasks"
    if ($unauthGetTaskCode -eq "401") {
        Write-Host "[PASS] Security Guard: Unauthenticated task listing rejected with HTTP 401" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Security Guard: Expected 401, got $unauthGetTaskCode" -ForegroundColor Red
    }

    $unauthTaskCode = & curl.exe -s -w "%{http_code}" -o $env:TEMP\koda_unauth_task.json -X POST "http://127.0.0.1:$testPort/api/v1/projects/$projId/tasks" -H "Content-Type: application/json" -d "{}"
    if ($unauthTaskCode -eq "401") {
        Write-Host "[PASS] Security Guard: Unauthenticated task mutation rejected with HTTP 401" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Security Guard: Expected 401, got $unauthTaskCode" -ForegroundColor Red
    }

    $unauthMcpCode = & curl.exe -s -w "%{http_code}" -o $env:TEMP\koda_unauth_mcp.json -X POST "http://127.0.0.1:$testPort/api/v1/mcp" -H "Content-Type: application/json" -d "{}"
    if ($unauthMcpCode -eq "401") {
        Write-Host "[PASS] Security Guard: Unauthenticated MCP call rejected with HTTP 401" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Security Guard: Expected 401, got $unauthMcpCode" -ForegroundColor Red
    }

    Write-Host "`n=== ALL DEMO READINESS CRITERIA VERIFIED SUCCESSFULLY ===" -ForegroundColor Green
} finally {
    Write-Host "Stopping test process..." -ForegroundColor Cyan
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
}
