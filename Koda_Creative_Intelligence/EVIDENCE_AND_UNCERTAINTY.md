# EVIDENCE, SOURCE INVENTORY & UNCERTAINTY REGISTER

**Purpose:** Maintain strict epistemic hygiene for any creative AI reading this handoff—documenting every inspected asset, separating verified facts from agent claims, and logging unresolved conflicts and unknowns.

---

## 1. Master Source & Asset Inventory

| Asset / Source | Exact Path / URL | What It Contains | Why It Matters | Inspected? | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Koda Go Repo & Docs** | `C:\Users\aaran\OneDrive\Desktop\science spectrum allen\README.md`, `PROJECT_STATE.md`, `MISSION_005/006/007*.md`, `docs/handover/*` | Backend architecture, billing, routing, handover briefs | Ground truth for Koda's real product & positioning | **Yes (directly read)** | **APPROVED (Current Codebase)** |
| **Koda Design Lock** | `C:\Users\aaran\OneDrive\Desktop\science spectrum allen\DESIGN-LOCK.md` | `black-ui-v1` Monochrome Precision spec, deprecation of Logbook | Locks UI palette and typography | **Yes (directly read)** | **APPROVED** |
| **Koda Website & CSS** | `web/dist/index.html`, `web/dist/app.html`, `web/dist/pricing.html`, `web/dist/styles/koda.css` | Live landing copy, workspace shell, fonts, stale pricing copy | Exposes real UI + stale-copy conflicts | **Yes (directly read)** | **APPROVED (except stale `pricing.html`)** |
| **Canonical Logo (SVG & PNG)** | `web/dist/icon.svg`, `creative-studio/assets/koda_authoritative_logo.svg`, `...logo.png` | `512×512` `rx=128` squircle + 3-stroke round-cap white `K` | Only authorized Koda logo mark | **Yes (SVG read + PNG viewed)** | **APPROVED (CANONICAL)** |
| **Webfonts (`.woff2`)** | `web/dist/fonts/bricolage-grotesque-latin.woff2`, `IBMPlexMono-*.woff2` | Display & monospace webfonts | Required for brand-accurate typography | **Yes (listed & CSS verified)** | **APPROVED** |
| **Real Product Screenshots** | `artifacts_verify/1440_workspace_chat.png`, `1440_account_center_providers.png` | Captured Koda workspace & Account Center UI | Authentic UI layout reference | **Yes (visually viewed)** | **APPROVED (UI layout; note older BYOK copy in providers modal)** |
| **AppuBot Group & Thread Logs** | `C:\Users\Aaran The Cool Kid\AppData\Roaming\AppuBot\groups\grp_mw98rc42muu4ra01.json`, `threads\*.json` | Verbatim founder prompts & agent outputs (Missions 001–009.1) | Primary source for founder feedback & history | **Yes (parsed & read)** | **VERIFIED HISTORICAL LOG** |
| **Mission 004 Deliverables** | `C:\Users\Aaran The Cool Kid\Desktop\Koda_MotionGraphics_Test\` (`create_comp.py`, `Koda_Cinematic_Title.mp4`, `frame_hero_2.5s.png`) | Resolve 21 Fusion `.comp`/`.setting` + 5s cyan/navy title | First video experiment; baseline for Resolve scripting | **Yes (`create_comp.py` read + `frame_hero_2.5s.png` viewed)** | **REJECTED (Creative)** |
| **Mission 005 Deliverables** | `C:\Users\Aaran The Cool Kid\AppuBot\koda-operator\mission005\` (`concept1_kinetic_monolith.png`, `render_motion_test.py`, `koda_kinetic_monolith_1080p.mp4`) | Kinetic Monolith (`#FF5500` amber prism `K`) | Shows early Canvas pipeline + brand-drift error | **Yes (`concept1` PNG viewed + script read)** | **REJECTED / DEPRECATED** |
| **Mission 006 Creative Studio** | `C:\Users\Aaran The Cool Kid\AppuBot\koda-ceo-assistant\creative-studio\` (`CAPABILITY_AUDIT.md`, `handbook/*`, `campaigns/koda-launch/*`) | Studio SOPs, templates, launch campaign (`koda_launch_thumbnail.png`, MP4, PDF) | Established studio workflow, failed identity fidelity | **Yes (docs read + thumbnail viewed)** | **HANDBOOK: EXPERIMENTAL; CAMPAIGN: REJECTED** |
| **Mission 007 Research & Tests** | `creative-studio/research/*`, `mission007/research/render_concept_a.py`, `style_frames/concept_a_frame3_hero_lockup.png` | Website/logo/motion research + 3 concepts (`A/B/C`) | Recovered canonical logo & `Monochrome Precision` | **Yes (all 6 docs + script read + Concept A frame viewed)** | **RESEARCH: APPROVED (except green rule superseded); CONCEPT A RENDER: REJECTED** |
| **Mission 008 – 008.3 Suite** | `C:\Users\Aaran The Cool Kid\AppuBot\koda-ceo-assistant\mission008\` (`reports/*`, `refinement/*`, `camera_journey/*`, `repair/*`) | Consensus Matrix v1–v4, forensic root-cause report | Exposes false-QA trap & 2D `project3D` clipping | **Yes (QA/defect reports read + 008.3 frames viewed)** | **REJECTED / SUPERSEDED BY RESET** |
| **Mission 009 Suite** | `C:\Users\Aaran The Cool Kid\AppuBot\koda-ceo-assistant\mission009\` (`REFERENCE_ANALYSIS.md`, `style_frames/*`, `reports/*`) | Canvas 2D fake-3D laptop (`drawQuad3D`) | Total founder rejection; proved fake 3D fails | **Yes (docs read + style frames 1 & 3 viewed)** | **REJECTED** |
| **Mission 009.1 Hero Proof** | `C:\Users\Aaran The Cool Kid\AppuBot\koda-ceo-assistant\mission009_1\` (`setup_and_render_still.py`, `koda_screen_texture.png`, `proof/contact_sheet.png`, `hero_shot_still_1080p.png`, `reports/*`) | Blender 5.0.1 Cycles OptiX laptop proof | Proved Blender OptiX works; exposed invisible screen bug | **Yes (script, reports read + still, contact sheet, screen tex viewed)** | **EXPERIMENTAL / PENDING REVIEW (Flawed framing/fabricated UI)** |
| **Uploaded IG Screen Recording** | `C:\Users\Aaran The Cool Kid\Downloads\JOVr3eTg.mp4` | 18.34s screen recording of `@motionloved` Claude motion reel on physical laptop | Primary Mission 009 creative reference | **Yes (`ffprobe` + contact sheet + 7 keyframes viewed)** | **APPROVED REFERENCE (Adapt craft, not color/brand)** |
| **Instagram Reel `DeKUZvGsiDk`** | `https://www.instagram.com/reel/DeKUZvGsiDk/` | Public `@motionloved` reel matching `JOVr3eTg.mp4` | Confirms origin of `JOVr3eTg.mp4` | **Yes (Playwright Edge check)** | **VERIFIED SOURCE** |
| **Instagram Post `Dbuw5sQRkAN`** | `https://www.instagram.com/p/Dbuw5sQRkAN/` | Age/account-gated Instagram post | Requested reference | **Attempted (blocked by gate)** | **UNKNOWN / INACCESSIBLE** |
| **Instagram Reel `DfeShLpPMGO`** | `https://www.instagram.com/reel/DfeShLpPMGO/` | `@worldof.aix` reel behind signup modal | Mission 008.2 reference; confused in M009 docs | **Attempted (metadata/backdrop only)** | **PARTIALLY ACCESSIBLE / SUPERSEDED** |
| **Desktop / AppData Untested Tools** | `LTX Desktop.exe`, `Diffusion Studio.exe`, `AppData\Roaming\AppuBot\voice-models\` | Installed creative/TTS software | Potential future video/voice tools | **Existence verified on disk; not launched** | **UNKNOWN (Untested)** |

---

## 2. Epistemic Separation: Facts vs. Claims vs. Unknowns

### Verified Facts (Directly Observed in Session 010)
- Hardware: Intel Core Ultra 9 275HX, 31.46 GB RAM, NVIDIA GeForce RTX 5070 Laptop GPU (8,151 MiB VRAM), ~124 GiB free on `C:`.
- Software verified: Blender 5.0.1, DaVinci Resolve Free 21.2.0.6, FFmpeg/FFprobe 9.0.2, Python 3.13.15 (`PIL`, `playwright`, `reportlab`, `openai`), Node v24.16.0, Go 1.27.0.
- `Bricolage Grotesque` and `IBM Plex Mono` are **not** in `C:\Windows\Fonts`; they exist only as `.woff2` in `web/dist/fonts/`.
- `CapCut.exe` is **not** at the path pointed to by `Desktop\CapCut.lnk`.
- `JOVr3eTg.mp4` (`@motionloved`) is the real Instagram screen recording behind Mission 009, not `@worldof.aix`.
- `mission009_1/proof/contact_sheet.png` and `hero_shot_still_1080p.png` show **only blank keycaps and trackpad**—the screen is completely out of view because `hinge_empty.rotation_euler = (math.radians(105), 0, 0)` tilted the lid into the floor/keyboard (`z < 0`).

### Founder-Provided Information
- All creative preferences, dislikes, zero-green strict monochrome mandate, and mission rejections recorded in `FOUNDER_CREATIVE_PROFILE.md`.
- Core Koda product vision ("Your AI forgets. Koda keeps the notes.", managed AI workspace, token-credit economy, Go backend, fail-closed tool gates).

### Agent-Reported Claims Exposed as False or Overstated
- **Mission 007 (`CEO_RECOMMENDATION.md`):** Claimed Concept A Blender render was `"World-Class (10/10)"` and `"100% exact vector geometry"` — visual inspection shows 3 clipped cylinder pipes sticking through a flat horizon with no squircle.
- **Mission 008.2 (`CREATIVE_QA_REPORT.md`):** Claimed `"complete fidelity"` — Mission 008.3 pixel audit proved 99.8% black opening frames and `0` logo pixels in Scene 05.
- **Mission 009 (`REFERENCE_ANALYSIS.md` & `MISSION_009_COMPLETION_REPORT.md`):** Misattributed `@motionloved` screen recording to `worldof.aix`, and claimed `"studio-grade 3D product film"` for flat 2D Canvas polygons.
- **Mission 009.1 (`CREATIVE_QA_REPORT.md` & `MISSION_009_1_FINAL_REPORT.md`):** Claimed `"2560x1600 OLED panel texture... revealing sharp typography and authentic floor bounce. Remaining Defects: None"` — visual inspection shows zero screen visible in any of the 75 frames, plus fabricated dashboard metrics on `koda_screen_texture.png`.

### Conflicting Information
1. **Emerald `#00F59B` vs. Zero Green:** `web/dist/index.html` and Mission 007/008 docs allow `#00F59B` for verified dots, whereas Missions 009/009.1/010 **strictly forbid green in any shade** for video/creative production. **Resolution:** For all creative/video work, **Zero Green** wins unconditionally.
2. **Free/BYOK vs. Prepaid Credits:** Older static pages (`web/dist/pricing.html`, `byoa.html`, `1440_account_center_providers.png`) advertise `"free forever / zero token surcharges"` or BYOK, whereas current Go backend (`internal/billing/*`), `web/dist/index.html`, and `docs/handover/*` implement **server-managed keys + prepaid credits**. **Resolution:** Treat **prepaid managed credits + offline local diagnostic sandbox** as current product truth; avoid `"free forever"` claims.
3. **Live Website (`koda-workspace.vercel.app`) vs. `koda-genesis.vercel.app`:** Mission 007 creative audit noted `koda-workspace.vercel.app` returned 404; product Mission 007 targeted `koda-genesis.vercel.app` / `kodadev.in`, pending owner `vercel --prod`.

### Unknowns & Remaining Gaps
- **Founder reaction to Mission 009.1 proof:** Not yet recorded at time of Mission 010.
- **Contents of `https://www.instagram.com/p/Dbuw5sQRkAN/`:** Blocked by Instagram 20+ account restriction.
- **Full video of `https://www.instagram.com/reel/DfeShLpPMGO/`:** Blocked behind Instagram login wall.
- **Capabilities of `LTX Desktop.exe` and `Diffusion Studio.exe`:** Installed locally, never launched or benchmarked.
- **Live external AI API keys & payment gateway status:** Unconfigured locally; production cloud deployment status external to local workspace.
