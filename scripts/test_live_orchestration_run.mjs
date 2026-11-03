import { KodaOrchestrator } from "../web/dist/app/orchestrator.js";

// Bridge caller that talks to actual live daemons via SSE streaming
async function callLiveBridge(providerId, prompt, onDelta) {
  const ports = {
    chatgpt: 8420,
    claude: 8421,
    gemini: 8422,
    perplexity: 8423
  };
  const port = ports[providerId];
  if (!port) throw new Error(`Unknown provider: ${providerId}`);

  const res = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "auto",
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!res.ok) {
    throw new Error(`HTTP error ${res.status}: ${await res.text()}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n");
    for (const line of lines) {
      if (line.startsWith("data: ") && !line.includes("[DONE]")) {
        try {
          const parsed = JSON.parse(line.slice(6));
          const delta = parsed.choices?.[0]?.delta?.content || "";
          if (delta) {
            fullText += delta;
            if (onDelta) onDelta(delta);
          }
        } catch (e) {}
      }
    }
  }

  return fullText.trim();
}

// Live API adapter for the orchestrator
const liveApi = {
  streamMessage: async (convId, req, cb) => {
    const payload = (typeof convId === "object" && convId !== null) ? convId : req;
    const callbacks = (typeof convId === "object" && convId !== null) ? req : cb;
    
    try {
      const output = await callLiveBridge(payload.providerId, payload.content, (delta) => {
        if (callbacks?.onDelta) callbacks.onDelta(delta);
      });
      if (callbacks?.onDone) {
        callbacks.onDone({ assistantMessage: { content: output } });
      }
    } catch (err) {
      if (callbacks?.onError) callbacks.onError(err);
      throw err;
    }
  }
};

const orchestrator = new KodaOrchestrator(liveApi);

console.log("================================================================");
console.log("       KODA MULTI-AGENT ORCHESTRATION ENGINE: LIVE TEST         ");
console.log("================================================================\n");

const prompt = process.argv[2] || "Research the latest fusion energy breakthroughs and write a Python simulation model.";
console.log(`Prompt: "${prompt}"\n`);

console.log("[1/3] Planning request with Koda Orchestrator...");
const plan = await orchestrator.planRequest(prompt);
console.log(`Summary: ${plan.summary}`);
console.log(`Is Multi-Step: ${plan.isMultiStep}`);
console.log("Planned Steps:");
plan.steps.forEach((step, idx) => {
  console.log(`  Step ${idx + 1}: [${step.providerId.toUpperCase()}] ${step.title}`);
  console.log(`    Specialist Rationale: ${step.rationale || "Auto-routed specialist"}`);
  console.log(`    Dependencies: [${step.dependencies?.join(", ") || "None (Initial)"}]`);
  console.log(`    Output Artifact Produced: [${step.outputArtifactKey}]`);
});

console.log("\n[2/3] Executing Live Multi-Agent Workflow DAG...");
const startTime = Date.now();

const wf = await orchestrator.executeWorkflow(plan, {
  onStepStart: (step) => {
    console.log(`\n----------------------------------------------------------------`);
    console.log(`>>> RUNNING STEP [${step.providerId.toUpperCase()}]: ${step.title}`);
    console.log(`----------------------------------------------------------------`);
  },
  onStepDelta: (step, delta) => {
    process.stdout.write(delta);
  },
  onStepDone: (step, fullText) => {
    console.log(`\n\n[✓] STEP COMPLETE: [${step.providerId.toUpperCase()}]`);
    console.log(`[✓] Captured Artifact: ${step.outputArtifactKey} (${fullText.length} characters)`);
  },
  onWorkflowDone: (workflow) => {
    console.log(`\n================================================================`);
    console.log(`[★] ALL STEPS COMPLETED SUCCESSFULLY! Total Time: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
    console.log(`================================================================\n`);
  }
});

console.log("[3/3] Final Combined Multi-Agent Deliverable:\n");
console.log(wf.deliverable);
