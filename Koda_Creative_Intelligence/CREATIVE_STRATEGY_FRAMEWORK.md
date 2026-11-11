# CREATIVE STRATEGY & RESEARCH FRAMEWORK

**Purpose:** Provide a repeatable workflow for a future creative AI to research real-world motion design, evaluate trends without falling for hype, turn references into original Koda concepts, and pitch production-feasible treatments.

---

## 1. Research Workflow (Studying Online Content Rigorously)

When researching video ideas and references from publicly accessible sources (recorded with exact **URLs** and **access dates**):

1. **Study Primary Craft Sources:**
   - **Commercial Product Films:** Apple, Teenage Engineering, Nothing, Linear, Vercel, Anthropic, Stripe launch films.
   - **Motion-Design Studios:** ManvsMachine, Ordinary Folk, BUCK, Tendril, Giant Ant, Builders Club.
   - **Short-Form Motion Creators:** Instagram Reels / YouTube / Behance / Vimeo breakdowns tagged `#motiondesign`, `#productanimation`, `#3dmotion`, `#kineticTypography` (recording creator handle, URL, date accessed).
2. **Deconstruct Across 6 Core Axes:**
   - **Hook (0.0–1.5s):** What visual contrast, physical reveal, or typographic provocation stops the scroll immediately?
   - **Camera & Staging:** Real 3D studio hardware vs. pure 2D kinetic graphics vs. live UI screen capture.
   - **Lighting & Value Contrast:** How does the piece create drama without relying on rainbow colors?
   - **Editing Rhythm:** Beat durations (e.g., 0.8s rapid cuts vs. 2.5s slow push-in) and sound-sync hits.
   - **Storytelling / Retention:** Setup -> tension/capability proof -> payoff/brand lockup.
   - **Typography & UI Legibility:** Font scale, tracking, contrast, and whether text stays legible on a mobile screen.

---

## 2. Anti-Hype & Trend Evaluation Rules

- **Do NOT treat view counts or likes as causal proof** that a specific camera trick or effect caused a video to succeed (distribution, creator audience size, trending audio, and caption hooks confound engagement metrics).
- **Do NOT promise virality.** Evaluate concepts on brand clarity, craft execution, and audience resonance—never speculative view guarantees.
- **Do NOT copy other creators' work.** Extract the *underlying craft principle* (e.g., *"screen emission reflecting off a glossy dark desk creates tangible hardware presence"*) and invent an original Koda execution using real Koda UI and monochrome branding.
- **Filter Out Off-Brand Trends:** Reject trends built on neon cyber-grids, meme captions, frenetic zoom-shakes, or rainbow gradients—even if popular—because they violate Koda's Monochrome Precision identity.

---

## 3. Turning References into Original Koda Concepts

### Step-by-Step Translation Loop
1. **Pick a Single Product Truth from `KODA_PRODUCT_CONTEXT.md`:**
   - *Truth A:* "Your AI forgets. Koda keeps the notes." (Pinned workspace memory across turns)
   - *Truth B:* "One workspace. Auto-routed or manual across frontier models."
   - *Truth C:* "Fail-closed human tool approval gates—nothing consequential runs without you."
2. **Select a Visual Metaphor Grounded in `REFERENCE_LIBRARY.md`:**
   - *Example:* Dark studio hardware + mirror-gloss tabletop + alternating Dark/Light Koda UI themes acting as practical light.
3. **Choose the Production Technique That Fits (Not Force One Tool):**
   - **Physical Product + Reflections + 3D Camera Moves** $\longrightarrow$ **Blender 5.0.1 Cycles (OptiX)** with pre-rendered `2560×1600` UI textures.
   - **Pure Kinetic Typography / UI Flow / Launch Explainer** $\longrightarrow$ **HTML5/CSS/SVG + Playwright Edge** (using `Bricolage Grotesque` & `IBM Plex Mono`) + optional **DaVinci Resolve 21** finishing.
   - **Hybrid (Highest Quality for Product Ads):** Render crisp 2D Koda UI & kinetic typography sequences in Playwright/Edge -> map onto the 3D Blender laptop OLED display -> shoot with motivated macro/studio lighting & camera choreography -> finish & mux audio in FFmpeg / Resolve.
   - **Experimental Untested Option:** Local AI video tools installed on disk (`LTX Desktop`, `Diffusion Studio`) require an explicit standalone capability test *before* being relied upon in a production pitch.

---

## 4. Mandatory 12-Part Concept Proposal Template

For every new video concept proposed to the founder, the creative AI **must** supply all 12 items below before any rendering begins:

1. **Concept & Intended Audience:** Title, core message, and exact viewer persona (e.g., AI power users tired of juggling subscriptions/losing context).
2. **Why the Idea Is Relevant:** How it solves a real positioning or product-clarity goal for Koda right now.
3. **Reference Evidence:** Exact URLs, inspection dates, and which *specific* craft principles (not assets) are adapted.
4. **Original Creative Treatment:** Narrative arc (Setup -> Product Proof -> Identity Lockup) in Koda's strict monochrome language.
5. **Opening Hook (0–2s):** Exact first visual + audio beat that earns attention without cheap gimmicks.
6. **Shot-by-Shot Outline:** Numbered shots with duration, framing, camera move, screen content, and transition into the next shot.
7. **Visual & Audio Direction:** Lighting setup, material finishes, typography rules, and layered sound design plan.
8. **Production Difficulty:** Low / Medium / High, identifying the hardest technical step (e.g., glossy reflection balance, legible UI framing).
9. **Required Tools & Assets:** Exact verified tools (`Blender 5.0.1`, `Playwright/Edge`, `FFmpeg 9.0.2`), fonts (`web/dist/fonts/`), canonical SVG (`web/dist/icon.svg`), and real UI screens.
10. **Estimated Effort:** Realistic build, render-time, and QA cycle estimate on the RTX 5070 workstation, starting with a 2–4s proof.
11. **Potential Creative Weaknesses:** Honest pre-mortem of where the concept could look flat, unreadable, cluttered, or generic.
12. **Evaluation Criteria:** Concrete proof-gate checks (both technical `ffprobe`/pixel checks and founder-facing visual criteria) that must pass before scaling to a full render.
