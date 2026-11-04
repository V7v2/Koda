import fs from 'fs';

const env = fs.readFileSync('.env', 'utf-8');
const key = env.match(/GROQ_API_KEY=(.*)/)[1].trim();

async function testGroq() {
  const models = ['llama-3.1-8b-instant', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
  for (const m of models) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0'
        },
        body: JSON.stringify({
          model: m,
          messages: [{ role: 'user', content: 'Say GROQ_FETCH_OK' }]
        })
      });
      const data = await res.json();
      if (res.ok) {
        console.log(`[PASS] Model ${m} is working: ${data.choices[0].message.content}`);
        return m;
      } else {
        console.log(`[FAIL] Model ${m} (${res.status}): ${data.error?.message || JSON.stringify(data)}`);
      }
    } catch (e) {
      console.log(`[ERR] Model ${m}: ${e.message}`);
    }
  }
}

testGroq();
