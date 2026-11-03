import { KodaOrchestrator } from "../web/dist/app/orchestrator.js";

// Mock API for testing router and workflow graph
const mockApi = {
  streamMessage: async (convId, req, cb) => {
    // Handle both 2-arg (payload, cb) and 3-arg (convId, payload, cb) signatures
    const payload = (typeof convId === "object" && convId !== null) ? convId : req;
    const callbacks = (typeof convId === "object" && convId !== null) ? req : cb;
    if (callbacks?.onDelta) {
      callbacks.onDelta(`[${(payload.providerId || "agent").toUpperCase()} SIMULATED OUTPUT for: ${(payload.content || "").slice(0, 40)}...]`);
    }
    if (callbacks?.onDone) {
      callbacks.onDone({ assistantMessage: { content: `Completed work by ${payload.providerId || "agent"}` } });
    }
  }
};

const orchestrator = new KodaOrchestrator(mockApi);

console.log("=== KODA MULTI-AGENT ORCHESTRATOR BENCHMARK ===");

const testCases = [
  {
    name: "Video Generation Single Specialist",
    prompt: "Generate a cinematic promotional video for our tech startup launch",
    expectedProvider: "gemini",
    expectedTaskType: "video_generation"
  },
  {
    name: "UI/UX Design Single Specialist",
    prompt: "Design a luxury dark mode typography and visual wireframe layout",
    expectedProvider: "claude",
    expectedTaskType: "design_uiux"
  },
  {
    name: "Code Generation Single Specialist",
    prompt: "Write a high-performance Python script with unit tests to parse CSV data",
    expectedProvider: "chatgpt",
    expectedTaskType: "coding"
  },
  {
    name: "Live Research Single Specialist",
    prompt: "Find the latest research papers and official citations about fusion energy breakthroughs",
    expectedProvider: "perplexity",
    expectedTaskType: "research"
  },
  {
    name: "Multi-Step Workflow: Video -> Design -> Website",
    prompt: "Generate a promotional video, design a website around it, and build the website.",
    isMultiStep: true,
    expectedSteps: ["gemini", "claude", "chatgpt"]
  }
];

let passed = 0;
for (const tc of testCases) {
  const plan = await orchestrator.planRequest(tc.prompt);
  console.log(`\nTest: ${tc.name}`);
  console.log(`Prompt: "${tc.prompt}"`);
  console.log(`Summary: ${plan.summary}`);
  console.log(`Steps (${plan.steps.length}):`);
  
  if (tc.isMultiStep) {
    const provs = plan.steps.map(s => s.providerId);
    console.log(` -> Providers in DAG: ${provs.join(" -> ")}`);
    const match = JSON.stringify(provs) === JSON.stringify(tc.expectedSteps);
    if (match && plan.isMultiStep) {
      console.log(" [PASS] Multi-step DAG correctly planned and ordered!");
      passed++;
    } else {
      console.log(" [FAIL] Expected:", tc.expectedSteps, "Got:", provs);
    }
  } else {
    const step = plan.steps[0];
    console.log(` -> Provider: ${step.providerId}, TaskType: ${step.taskType}`);
    if (step.providerId === tc.expectedProvider && step.taskType === tc.expectedTaskType) {
      console.log(" [PASS] Specialist matched perfectly!");
      passed++;
    } else {
      console.log(` [FAIL] Expected: ${tc.expectedProvider}/${tc.expectedTaskType}, Got: ${step.providerId}/${step.taskType}`);
    }
  }
}

console.log(`\n===========================================`);
console.log(`ROUTING ACCURACY: ${passed}/${testCases.length} (${(passed/testCases.length)*100}%)`);
console.log(`===========================================`);

// Now test DAG execution with artifact passing
console.log("\nTesting DAG Execution & Artifact Transfer...");
const multiPlan = await orchestrator.planRequest("Generate a promotional video, design a website around it, and build the website.");
let executedSteps = [];
await orchestrator.executeWorkflow(multiPlan, {
  onStepStart: (s) => console.log(`[*] Starting: [${s.providerId.toUpperCase()}] ${s.title}`),
  onStepDone: (s, text) => {
    console.log(`[+] Finished: [${s.providerId.toUpperCase()}] -> Produced artifact [${s.outputArtifactKey}]`);
    executedSteps.push(s.stepId);
  },
  onWorkflowDone: (wf) => {
    console.log(`[SUCCESS] Workflow ${wf.plan.id} completed state: ${wf.state}`);
  }
});

const artifacts = orchestrator.listArtifacts();
console.log(`Artifacts stored in manager: ${artifacts.length}`);
for (const art of artifacts) {
  console.log(` - Artifact '${art.key}' from ${art.providerId.toUpperCase()}: ${art.title}`);
}
