/**
 * KODA GROQ ROUTER & DECISION BACKEND SCRIPT
 *
 * Uses native fetch to send routing requests to Groq's high-speed inference API.
 * Targets 'llama-3.1-8b-instant' with automatic resilient fallback.
 * Evaluates the user's request and returns the structured decision JSON.
 */

import fs from 'fs';
import path from 'path';

export function getGroqApiKey() {
  if (process.env.GROQ_API_KEY) {
    return process.env.GROQ_API_KEY.trim();
  }
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf-8');
      const match = content.match(/GROQ_API_KEY=(.*)/);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
  } catch (_) {}
  return '';
}

/**
 * Sends a user prompt to Groq (llama-3.1-8b-instant) and returns the decision response.
 *
 * @param {string} prompt - The user's input request
 * @param {object} [options] - Optional overrides (e.g. model, temperature)
 * @returns {Promise<object>} The structured decision response
 */
export async function routeWithGroq(prompt, options = {}) {
  const apiKey = options.apiKey || getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY not found in process.env or .env file');
  }

  const systemPrompt = `You are Koda's AI Orchestration and Decision Engine.
Your job is task understanding, intent classification, provider selection, and workflow planning.
You coordinate specialized frontier AI providers:
- "gemini": Specialist for promotional videos, cinematic scripts, 3D/video concepts, and image generation.
- "claude": Specialist for UI/UX design systems, visual direction, typography, palettes, and wireframes.
- "chatgpt": Specialist for code generation, software engineering, frontend/backend implementation, and debugging.
- "perplexity": Specialist for live web research, factual verification, source discovery, and citations.

For the given user request:
1. Determine if it requires a single specialist or a multi-agent sequence.
2. If multi-agent, break it down into sequential steps where each step produces a named artifact passed to the next.
3. Provide clear, enthusiastic reasoning for why each specialist was chosen.

Respond ONLY with valid, raw JSON (no markdown fences, no extra text):
{
  "summary": "Short 1-sentence summary of the execution plan",
  "isMultiStep": true or false,
  "specialist": "gemini" | "claude" | "chatgpt" | "perplexity",
  "reasoning": "Why this provider or workflow was selected",
  "steps": [
    {
      "stepId": "unique_string",
      "providerId": "gemini" | "claude" | "chatgpt" | "perplexity",
      "taskType": "video_generation" | "design_uiux" | "coding" | "research",
      "title": "Human readable title",
      "rationale": "Why this specialist was chosen for this step",
      "outputArtifactKey": "output_key_name"
    }
  ]
}`;

  // Prioritize requested llama-3.1-8b-instant, with resilient fallbacks
  const models = [
    options.model || 'llama-3.1-8b-instant',
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b'
  ];

  let lastError = null;

  for (const model of models) {
    try {
      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Koda-Router/1.0'
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt }
          ],
          temperature: options.temperature || 0.1,
          response_format: { type: 'json_object' }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        lastError = `Groq API Error HTTP ${response.status} (${model}): ${errText}`;
        continue;
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || '{}';
      const parsed = JSON.parse(content);

      return {
        ok: true,
        modelUsed: model,
        decision: parsed,
        raw: data
      };
    } catch (err) {
      lastError = err.message;
    }
  }

  throw new Error(`Failed to route with Groq: ${lastError}`);
}

// Standalone execution test
if (process.argv[1] && process.argv[1].endsWith('groq_router.js')) {
  const testPrompt = process.argv[2] || "Generate a promotional video, design a website around it, and build the website.";
  console.log(`Testing Groq Decision Router on prompt: "${testPrompt}"\n`);
  
  routeWithGroq(testPrompt)
    .then(result => {
      console.log(`[✓] SUCCESS using model: ${result.modelUsed}`);
      console.log('Decision Response:');
      console.log(JSON.stringify(result.decision, null, 2));
    })
    .catch(err => {
      console.error('[✗] ERROR:', err.message);
      process.exit(1);
    });
}
