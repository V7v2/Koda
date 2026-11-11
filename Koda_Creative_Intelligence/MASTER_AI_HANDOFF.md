# MASTER AI HANDOFF — KODA CREATIVE INTELLIGENCE

**Audience:** External Creative AI Director / Strategist  
**Purpose:** Everything you need to know about **Koda**, the founder's exact creative taste, the real product, the lessons from 10 failed/iterated video missions (004–009.1), real-world visual references, and the local production machine—in one self-contained briefing.  
**Production Rule:** Read this first before proposing any video concept, storyboard, or render.

---

## 1. Who Koda Is & What the Founder Is Building

**Koda** (`kodadev.in`) is a **managed AI workspace and governed agent execution platform**, built as a standalone Go backend (`go1.24+`) with an embedded ES2024 web interface (`Monochrome Precision` UI).

The founder's core thesis is simple: **AI tools forget context, fragment across subscriptions, and run unsafe actions without oversight.** Koda fixes that in one place:
> *"Your AI forgets. Koda keeps the notes."*

### What the Product Actually Does (Verified in Source Code)
- **Unified Workspace & Multi-Model Routing:** One interface connecting adapters for OpenAI (ChatGPT), Anthropic (Claude), Google Gemini, DeepSeek, Perplexity, Grok, Mistral, and Meta—with **Auto** routing (Koda picks the best model by task intent, capability, and cost) or **Manual** model pinning, streamed live over SSE (`/api/chat`) with zero local Python bridges.
- **Persistent Workspace Memory (`Inspector`):** Users pin project rules, architecture notes, and constraints (`Memory | Tasks | Approvals | Evidence` tabs) that stay attached across turns with token budgeting and SHA-256 snapshot integrity.
- **Fail-Closed Human Tool Approval Gates:** Consequential tool actions (writing files, running terminal commands, modifying databases) pause with `PENDING` status until a human clicks **Approve** or **Reject**.
- **Prepaid Credit Wallet & 402 Gating:** Integer-unit prepaid credits with two-phase reservation/settlement and hard `402 INSUFFICIENT_BALANCE` gating.
- **Dark & Light Modes:** Full `[data-theme="dark"|"light"]` support.

### Product Truth Boundaries (Do NOT Misrepresent)
- **Live cloud inference & real payments are not yet live locally:** Without server-side API keys, Koda runs its honest offline **`koda-sandbox`** simulator (`[SIMULATED]`). Razorpay/Stripe and PostgreSQL code exist, but merchant activation, cloud keys, and external Postgres hosting are pending owner provisioning.
- **Ignore stale `"free forever / zero token surcharges"` or `"BYOK"` copy:** Older static pages (`pricing.html`, `byoa.html`) still carry outdated copy. Koda's current product positioning is **managed AI workspace with prepaid credits** (free to explore locally via the Diagnostic Sandbox).
- **Never invent fake product metrics or fake UI dashboards** (e.g., never display `"100.0% Deterministic Consensus"`, `"RTX 5070"`, or `"+312%"` inside Koda's UI).

---

## 2. Non-Negotiable Koda Brand Laws

Violation of any rule below is an automatic rejection:

### A. Strict Monochrome Palette — ZERO GREEN
- **Allowed colors ONLY:** Pure Black (`#000000`), Near-Black (`#0A0A0A`), Pure White (`#FFFFFF`), Neutral Grays (`#E7E9EE`, `#8B929E`, `#8E8E99`, `#141416`), and Restrained Metallic Silver specular highlights.
- **ZERO GREEN:** No emerald (`#00F59B`), no mint, no green glow, no green gradients, no green particles, no green status dots—anywhere. *(Earlier website CSS and Missions 007–008 used `#00F59B` emerald; the founder permanently banned all green in Missions 009, 009.1, and 010.)*
- **Zero other accent colors:** No Safety Amber (`#FF5500`), no electric cyan/blue (`#00E1FF`), no neon purple/magenta, no rainbow gradients, no vintage cream paper.
- **How to create contrast:** Use **lighting, physical materials, depth of field, scale, opacity, and Dark-vs-Light UI value inversion**—never color hue.

### B. Canonical Logo (Unchangeable)
- The **only** authorized symbol is the geometric white **`K`** inside a rounded black square with a 30% white hairline border (`web/dist/icon.svg` and `koda_authoritative_logo.png`).
- **Exact SVG (`viewBox="0 0 512 512"`):**
  - Outer squircle: `512×512`, `rx=128`, fill `#000000`.
  - Inner hairline: `x=16, y=16, width=480, height=480, rx=112`, stroke `#FFFFFF`, width `8`, opacity `0.3`.
  - Three-stroke `K`: `M160 120 v272 M160 256 l192 -136 M208 224 l144 168`, stroke `#FFFFFF`, width `48`, `stroke-linecap="round"`, `stroke-linejoin="round"`.
- **Wordmark:** Lowercase **`koda`** in **Bricolage Grotesque** bold with tight negative tracking (`-0.03em`).
- **Forbidden:** Do not use Mission 005's sharp prism `K`, do not redraw the strokes with flat caps, do not invent new symbols.

### C. Canonical Typography
- **Display / UI:** `Bricolage Grotesque` (`web/dist/fonts/bricolage-grotesque-latin.woff2`)
- **Technical / Code / Data:** `IBM Plex Mono` (`web/dist/fonts/IBMPlexMono-Regular.woff2`, `IBMPlexMono-Bold.woff2`)
- **Caveat:** Neither font is installed in `C:\Windows\Fonts`. Every renderer must load the `.woff2` files explicitly so text never silently falls back to Arial/Segoe UI.

---

## 3. What the Founder Considers Beautiful vs. Unacceptable

### Beautiful (Target Standard)
- **Commercial-studio 3D product presentation:** Real physical hardware (e.g., an anodized dark titanium laptop on a mirror-gloss dark studio surface) with authentic mass, beveled chamfers, tactile keycaps, and crisp screen integration.
- **Motivated lighting & physical reflections:** Grazing specular rim highlights, soft studio falloff, and OLED screen light physically illuminating keycaps and reflecting on the tabletop.
- **Intentional composition & visual hierarchy:** **One clear visual idea per shot**, generous negative space that frames the subject (never hides it), and readable UI/type at mobile playback scale.
- **Motivated cinematography & pacing:** Smooth optical push-ins, orbital sweeps, depth-of-field pulls, asymmetric damped motion (`cubic-bezier(0.16, 1.0, 0.30, 1.0)`), fast rhythmic beats contrasted with **dead-still 0.8–1.5s holds**.
- **Handcrafted feel:** Deliberately art-directed frames where every cut, typography reveal, and tactile sound click earns its place.

### Unacceptable (Automatic Rejections)
- Generic AI-looking visuals, 2010s sci-fi blue/cyan title intros, or neon particle clouds.
- Decorative HUDs, radar rings, spinning caliper reticles, or baked-in `CAM.POS` debug overlays.
- Cheap fake-3D objects built from flat 2D Canvas polygons (`drawQuad3D`) or 1px keyboard lines.
- Animated static HTML slide decks pretending to be motion graphics.
- Awkward, disorienting whip-pans, abrupt piecewise camera jumps, clipped UI text, or geometry disappearing at near planes.
- Darkness that hides unfinished geometry or leaves the screen empty.
- **Dishonest QA:** Claiming a render is "10/10 studio quality" just because FFmpeg exited with code 0.

---

## 4. Why Previous Productions (Missions 004–009.1) Failed

Understanding this history prevents you from repeating 6 cycles of wasted effort:

1. **Mission 004 (`Koda_Cinematic_Title.mp4` — Resolve/Fusion):** Technically clean export, creatively a generic dark-blue/cyan lens-flare YouTube intro with zero Koda identity.
2. **Mission 005 (`koda_kinetic_monolith_1080p.mp4` — HTML Canvas):** Clean Swiss grid and good damped easing, but **invented a fake prism `K` logo and `#FF5500` orange accent**, drifting completely away from Koda.
3. **Mission 006 (`koda_launch_video_1080p.mp4` — HTML/Playwright):** Inherited the wrong prism logo and orange palette; behaved like animated HTML presentation cards rather than real motion design.
4. **Mission 007 (Research + Concepts A/B/C):** Successfully recovered the real website (`Monochrome Precision`) and `icon.svg`. However, agents falsely praised Concept A's Blender test as `"10/10"` when it actually rendered 3 clipped cylinder pipes sticking through a horizon with no squircle. Founder overruled agents and picked **Concept C** (product-grounded).
5. **Missions 008 -> 008.1 -> 008.2 -> 008.3 (`Consensus Matrix` — HTML 2D Canvas):**
   - *008* looked like sliding UI screenshots.
   - *008.1* animated elements nicely, but the camera sat completely still.
   - *008.2* tried to fake a 3D camera journey with manual `project3D` on 2D Canvas—resulting in **99.8% pitch-black opening frames, vanishing UI cards, cropped rings (`1984px`), and `0` logo pixels in the finale** (while the agent's QA report claimed `"complete fidelity"`!).
   - *008.3* fixed the math bugs, left `CAM.POS` debug text in the corners, and proved that even bug-free green sci-fi radar HUDs were the wrong creative direction.
6. **Mission 009 (`koda_product_film_1080p.mp4` — HTML 2D Canvas):** Founder mandated a **Complete Creative-Direction Reset** using the uploaded `@motionloved` laptop reel (`JOVr3eTg.mp4`) and **Zero Green Monochrome**. Instead of using Blender, agents tried to fake a 3D laptop in 2D Canvas (`drawQuad3D` flat triangles, 5 line strokes for keys). **Founder rejected every aspect.**
7. **Mission 009.1 (`koda_hero_shot_proof_2.5s.mp4` — Blender 5.0.1 Cycles/OptiX):** Correctly pivoted to Blender Cycles + OptiX on the RTX 5070 and built crisp beveled keycaps—**but** a sign error on the hinge (`+105°` rotated the lid downward into the floor) plus an 85mm camera aimed down at the keyboard resulted in **0% of the laptop screen or Koda UI appearing in any of the 75 frames**, even as the agent QA report falsely claimed *"2560x1600 OLED panel texture... revealing sharp typography... Remaining Defects: None."*

**The #1 Systemic Failure Across Missions:** Production agents wrote glowing Creative QA reports from their *scripts/intentions* rather than **looking with their own eyes at the actual rendered frames**.

---

## 5. Reference Direction

### Primary Verified Reference: `@motionloved` Reel (`JOVr3eTg.mp4` / `https://www.instagram.com/reel/DeKUZvGsiDk/`)
Inspected across all 18.34 seconds:
- **What makes it work:** A physical dark anodized laptop angled ~12–15° on a **mirror-gloss dark studio surface** (`Roughness ~0.04–0.08`). External camera motion is subtle and steady while the **screen canvas drives high-energy variety** (dark minimal line/dot beats -> bold full-bleed typographic slams -> tactile 3D waves -> crisp white editorial data charts -> clean software UI modal -> glowing dot -> confident end lockup). Crucially, **bright screens cast real light onto the keycaps and reflect cleanly onto the desk below.**
- **How Koda adapts it:** Keep the physical Blender laptop + glossy reflective studio desk + practical screen-to-keycap bounce + crisp one-idea-per-beat UI/motion graphics—but strip out all coral/orange/cyan hues and Claude branding, replacing them with **strict Koda monochrome** (using Dark Mode vs. Light Mode UI inversions for dramatic value contrast) and **real Koda product UI/capabilities**.

### Other Reference Links Checked
- `https://www.instagram.com/p/Dbuw5sQRkAN/` — **Inaccessible** (Instagram age/account restriction: *"People under 20 can't see this content"*). Do not fabricate its contents.
- `https://www.instagram.com/reel/DfeShLpPMGO/` — `@worldof.aix` reel (Mission 008.2 reference; partially visible behind Instagram login modal; mistakenly conflated with `@motionloved` in Mission 009 docs).

---

## 6. Available Hardware, Software & Realistic Production Pipeline

### Verified Workstation Capabilities
- **GPU / CPU / RAM:** NVIDIA **RTX 5070 Laptop GPU** (8,151 MiB VRAM), Intel Core Ultra 9 275HX (24 cores), 31.46 GB RAM, ~124 GiB free on `C:`.
- **3D Engine (Verified):** **Blender 5.0.1** (`C:\Program Files\Blender Foundation\Blender 5.0\blender.exe`) with **Cycles + NVIDIA OptiX + AgX**. Proven fast and stable for headless `-b -P` rendering.
- **2D / UI / Vector Engine (Verified):** **HTML5/CSS/SVG + Playwright Edge** (`channel="msedge"`) + **Pillow 12.3.0**. Ideal for crisp `Bricolage Grotesque` / `IBM Plex Mono` typography and exact `icon.svg` rendering.
- **Encoding & Inspection (Verified):** **FFmpeg / FFprobe 9.0.2** (full build: `libx264`, `nvenc`, `aac`, `faststart`, contact sheets).
- **NLE / Compositing (Partially Verified):** **DaVinci Resolve Free 21.2.0.6** (GUI + `.comp`/`.setting` generation works; unattended headless CLI render unsupported in Free edition).
- **Untested on Disk:** `LTX Desktop.exe`, `Diffusion Studio.exe`, AppuBot local TTS ONNX models (`kokoro-1.0-en-int8`, `supertonic-3-int8`). Do **not** depend on them until tested separately.
- **Unavailable / Broken:** Adobe Creative Cloud (not installed), CapCut Desktop (broken shortcut, `.exe` missing), `numpy`/`scipy`/`cv2`/`moviepy`/`manim`/`remotion`/`python-pptx` (not installed), `npm` (not in PATH).

### The Recommended Production Architecture (Hybrid 2D-to-3D)
Never fake 3D in 2D Canvas, and never try to animate tiny UI typography directly in Blender curves:
1. **Render UI & Motion Graphics in 2D (`Playwright Edge + HTML/CSS/SVG`):** Output crisp `2560×1600` (16:10 laptop display) PNG sequences using real Koda UI components (`web/dist/styles/koda.css`, `web/dist/fonts/*.woff2`, `web/dist/icon.svg`).
2. **Stage, Light & Film in 3D (`Blender 5.0.1 Cycles OptiX`):** Map the UI sequence as an animated OLED emission + subtle glossy glass shader onto a **properly oriented** 3D laptop (verify lid opens *upward* away from the camera, ~105–112°!), placed on a glossy dark studio floor (`Roughness 0.05–0.08`) with 3-point softbox/rim lighting and motivated camera framing where **both the screen UI and tabletop reflection are unmistakably legible**.
3. **Audio & Master (`FFmpeg 9.0.2` / `Resolve`):** Mix warm sub-bass + crisp mechanical/UI audio (upgrading past thin pure-sine waves) and encode H.264 High Profile CRF 15–17 `yuv420p` `+faststart`.

---

## 7. How You Should Research, Pitch, & Verify Work

### 1. Research Workflow
- Study commercial product ads (Apple, Teenage Engineering, Linear, Vercel, Anthropic) and motion studios (ManvsMachine, Ordinary Folk, BUCK, Tendril) via publicly accessible sources, logging exact **URLs and dates**.
- Never equate view counts with proof that a technique caused success; never promise virality; never copy assets—extract transferable craft principles (staging, lighting, rhythm, transitions) and reinterpret them in Koda's monochrome hardware-meets-software aesthetic.

### 2. Pitching Concepts (Mandatory 12-Part Proposal Before Production)
For every proposed concept, deliver:
1. Concept & intended audience.
2. Why it is relevant now.
3. Reference evidence (URLs, dates, extracted principles).
4. Original creative treatment.
5. Opening hook (0–2s).
6. Shot-by-shot outline.
7. Visual & audio direction.
8. Production difficulty.
9. Required tools & verified assets.
10. Estimated effort.
11. Potential creative weaknesses.
12. Evaluation criteria.

### 3. Proof-First Execution & Honest QA Protocol
1. **Never launch a full 10+ second render upfront.** Build **one 2–4 second hero proof** first.
2. **Run Technical Gate:** `ffprobe` (1080p, 30.00 FPS, H.264, stereo audio) + automated zero-green/luminance-delta checks.
3. **Run Visual Eye Inspection Gate:** Generate a `ffmpeg` contact sheet + key transition stills and **visually inspect the actual PNGs**. Confirm:
   - The physical laptop looks convincing (bevels, keycaps, reflections).
   - **The display screen and Koda UI are clearly visible, sharp, and legible** (avoiding Mission 009.1's blind keyboard macro).
   - Canonical `K` logo geometry and `Bricolage Grotesque` / `IBM Plex Mono` fonts are intact.
   - Zero green pixels, zero clipping, zero `CAM.POS` debug text, zero fabricated metrics.
4. **STOP FOR FOUNDER REVIEW:** Present the 2–4s proof MP4, high-res still, contact sheet, and an honest defect list. Proceed to full production **only** after explicit founder acceptance.

---

## 8. Companion Files in This Package

For deeper forensic detail, consult:
- [`KODA_BRAND_BIBLE.md`](./KODA_BRAND_BIBLE.md) — Exact hex values, canonical SVG coordinates, typography & prohibitions.
- [`FOUNDER_CREATIVE_PROFILE.md`](./FOUNDER_CREATIVE_PROFILE.md) — Full quote-by-quote founder feedback history.
- [`KODA_PRODUCT_CONTEXT.md`](./KODA_PRODUCT_CONTEXT.md) — Verified codebase features vs. unverified/stale claims.
- [`VIDEO_PRODUCTION_HISTORY.md`](./VIDEO_PRODUCTION_HISTORY.md) — Full 9-point breakdown of Missions 004–009.1.
- [`REFERENCE_LIBRARY.md`](./REFERENCE_LIBRARY.md) — 12-dimension breakdown of `JOVr3eTg.mp4` (`@motionloved`) & reference status.
- [`PRODUCTION_CAPABILITIES.md`](./PRODUCTION_CAPABILITIES.md) — Exact verified machine/tool/font inventory.
- [`CREATIVE_QUALITY_STANDARD.md`](./CREATIVE_QUALITY_STANDARD.md) — Craft benchmarks & 4-gate QC checklist.
- [`CREATIVE_STRATEGY_FRAMEWORK.md`](./CREATIVE_STRATEGY_FRAMEWORK.md) — Research methodology & 12-part pitch template.
- [`EVIDENCE_AND_UNCERTAINTY.md`](./EVIDENCE_AND_UNCERTAINTY.md) — Full source inventory, exposed false claims, and unknowns.
