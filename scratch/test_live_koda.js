// scratch/test_live_koda.js
// Comprehensive live functional test of Koda Genesis 001.1 daemon & endpoints

const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { URL } = require('url');

const PORT = 8420;
const TEST_DATA_DIR = path.join(os.tmpdir(), `koda_live_test_${Date.now()}`);

function request(method, pathName, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: '127.0.0.1',
      port: PORT,
      path: pathName,
      method: method,
      headers: {
        'Accept': 'application/json',
        ...headers
      }
    };
    if (body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (e) {}
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
          json: json
        });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function runLiveTests() {
  console.log(`Starting Koda on 127.0.0.1:${PORT} with data dir: ${TEST_DATA_DIR}`);
  if (!fs.existsSync(TEST_DATA_DIR)) fs.mkdirSync(TEST_DATA_DIR, { recursive: true });

  const kodaProc = spawn('.\\koda.exe', [`-port=${PORT}`, `-data-dir=${TEST_DATA_DIR}`], {
    stdio: ['ignore', 'pipe', 'pipe']
  });

  kodaProc.stdout.on('data', (d) => {
    // console.log(`[stdout] ${d.toString().trim()}`);
  });
  kodaProc.stderr.on('data', (d) => {
    // console.error(`[stderr] ${d.toString().trim()}`);
  });

  // Give server 1.5 seconds to bind
  await new Promise(r => setTimeout(r, 1500));

  const results = [];
  function assert(name, condition, details = '') {
    if (condition) {
      console.log(`[PASS] ${name} ${details ? '— ' + details : ''}`);
      results.push({ name, pass: true, details });
    } else {
      console.error(`[FAIL] ${name} — ${details}`);
      results.push({ name, pass: false, details });
    }
  }

  try {
    // 1. Health check
    const health = await request('GET', '/api/v1/health');
    assert('Health Check (GET /api/v1/health)', health.statusCode === 200 && health.json?.status === 'ok', `status=${health.json?.status}`);

    // 2. Static App Serving check
    const appHtml = await request('GET', '/app.html', { 'Accept': 'text/html' });
    assert('Static App Serving (GET /app.html)', appHtml.statusCode === 200 && appHtml.body.includes('koda-app'), `size=${appHtml.body.length} bytes`);

    const indexHtml = await request('GET', '/', { 'Accept': 'text/html' });
    assert('Landing Page Serving (GET /)', indexHtml.statusCode === 200 && indexHtml.body.includes('KODA'), `size=${indexHtml.body.length} bytes`);

    // 3. Bootstrap check
    const boot = await request('GET', '/api/v1/bootstrap');
    const sessionToken = boot.json?.sessionToken;
    assert('Bootstrap (GET /api/v1/bootstrap)', boot.statusCode === 200 && !!sessionToken, `sessionToken=${sessionToken?.slice(0, 8)}...`);
    const gAuth = boot.json?.googleAuth;
    assert('Google OAuth in Bootstrap', gAuth && gAuth.configured === true && gAuth.authenticated === false, `configured=${gAuth?.configured}, authenticated=${gAuth?.authenticated}`);

    const authHeaders = {
      'X-Koda-Session-Token': sessionToken
    };

    // 4. Projects and Context preview
    const projId = boot.json?.projects?.[0]?.id || 'proj_genesis01';
    const ctx = await request('GET', `/api/v1/projects/${projId}/context-preview`, authHeaders);
    assert('Context Preview (GET .../context-preview)', ctx.statusCode === 200 && typeof ctx.json?.estimatedTokens === 'number', `tokens=${ctx.json?.estimatedTokens}`);

    // 5. Create conversation
    const convResp = await request('POST', '/api/v1/conversations', authHeaders, JSON.stringify({
      projectId: projId,
      title: 'Live Chat Test',
      providerId: 'gemini',
      modelId: 'gemini-2.0-flash'
    }));
    const convId = convResp.json?.id;
    assert('Create Conversation (POST /api/v1/conversations)', convResp.statusCode === 201 && !!convId, `convId=${convId}`);

    // 6. Test Chat path with AUTO mode (no provider connected)
    const chatMsg = {
      content: 'Hello, briefly explain what you can do.',
      providerId: 'auto',
      modelId: 'auto'
    };
    const streamResp = await request('POST', `/api/v1/conversations/${convId}/messages/stream`, authHeaders, JSON.stringify(chatMsg));
    assert('AUTO Mode Honest Error when Unconfigured', streamResp.statusCode === 428, `status=${streamResp.statusCode}, code=${streamResp.json?.code}`);
    assert('Zero Fabricated Inference in AUTO Mode', streamResp.json?.error?.includes('No AI provider is connected yet'), `message="${streamResp.json?.error}"`);

    // 7. Test Sandbox Diagnostic Response
    const sandboxMsg = {
      content: 'who are you',
      providerId: 'koda-sandbox',
      modelId: 'koda-diagnostic-v1'
    };
    const sandboxResp = await request('POST', `/api/v1/conversations/${convId}/messages/stream`, authHeaders, JSON.stringify(sandboxMsg));
    assert('Sandbox Diagnostic Status', sandboxResp.statusCode === 200, `status=${sandboxResp.statusCode}`);
    assert('Sandbox Diagnostic Response Labeling', sandboxResp.body.includes('[SIMULATED — KODA LOCAL DIAGNOSTIC SANDBOX]'), 'properly labeled diagnostic response');
    assert('No Raw __INLINE_CODE__ Leaks', !sandboxResp.body.includes('_INLINE_CODE_') && !sandboxResp.body.includes('@@KODA_INLINE_CODE_'), 'clean token delimiters');

    // 8. Test Natural Greeting in Sandbox
    const greetingMsg = {
      content: 'hello',
      providerId: 'koda-sandbox',
      modelId: 'koda-diagnostic-v1'
    };
    const greetingResp = await request('POST', `/api/v1/conversations/${convId}/messages/stream`, authHeaders, JSON.stringify(greetingMsg));
    assert('Natural Greeting ("hello" -> "Hey! How can I help you today?")', greetingResp.body.includes('Hey! How can I help you today?'), 'greeting returned naturally');
    assert('No Diagnostic Essay on Natural Greeting', !greetingResp.body.includes('Koda\'s core architecture is fully active in this session'), 'clean response');

    // 9. Test Google OAuth initiation with PKCE (configured in .env)
    const oauthLogin = await request('GET', '/auth/google/login?return_to=/app.html', { 'Accept': 'text/html' });
    assert('OAuth Login 302 Redirect', oauthLogin.statusCode === 302, `status=${oauthLogin.statusCode}`);
    const redirLoc = oauthLogin.headers['location'] || '';
    assert('OAuth Google Authorization URL Generated', redirLoc.startsWith('https://accounts.google.com/o/oauth2/v2/auth'), `target=${redirLoc.slice(0, 45)}...`);
    
    const parsedURL = new URL(redirLoc);
    assert('OAuth Client ID Verified', parsedURL.searchParams.get('client_id').includes('1083594424497'), 'client_id present');
    assert('OAuth PKCE Challenge (S256) Verified', parsedURL.searchParams.get('code_challenge_method') === 'S256' && !!parsedURL.searchParams.get('code_challenge'), 'PKCE S256 present');
    assert('OAuth Scopes Verified (openid email profile)', parsedURL.searchParams.get('scope') === 'openid email profile', 'minimal OIDC identity scopes');

    // 10. Test Security Guard (Unauthorized API call rejected with 401)
    const unauth = await request('GET', `/api/v1/projects/${projId}/tasks`);
    assert('Security Guard (401 on Missing Session Token)', unauth.statusCode === 401, `status=${unauth.statusCode}`);

    console.log('\n=== LIVE LOCAL TEST SUMMARY ===');
    const passed = results.filter(r => r.pass).length;
    console.log(`Total Checks: ${results.length} | Passed: ${passed} | Failed: ${results.length - passed}`);
    if (passed === results.length) {
      console.log('>>> ALL LIVE FUNCTIONAL CHECKS PASSED WITH 100% SUCCESS <<<');
    }

  } finally {
    console.log('Shutting down local Koda test server...');
    kodaProc.kill('SIGTERM');
    try {
      fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
    } catch (e) {}
  }
}

runLiveTests().catch(err => {
  console.error('Fatal live test error:', err);
  process.exit(1);
});
