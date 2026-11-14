# KODA VIDEO PRODUCTION HISTORY (Missions 004 – 009.1)

**Purpose:** Chronological post-mortem of every Koda video and motion-design mission conducted on Nov 9–10, 2026 via AppuBot (`Koda CEO Assistant` & `Koda Operator`), contrasting **agent-reported claims** against **verified visual evidence** and **actual founder feedback**.

> **Disambiguation Note (Two Separate Mission Numbering Tracks):**
> Inside the Koda repository (`science spectrum allen/`), *engineering/business* Missions 005, 006, and 007 produced `MISSION_005_REPORT.md`, `MISSION_006_FINAL_REPORT.md`, and `MISSION_007_FINAL_REPORT.md` (product acceptance, handover docs, Vercel/Railway prep). Inside AppuBot (`C:\Users\Aaran The Cool Kid\AppuBot\`), *creative* Missions 004–009.1 produced videos and brand research. Prior to Mission 004, Missions 001–003 audited Koda Operator's desktop automation and DaVinci Resolve 21 integration.

---

## Summary Timeline

| Mission | Date / Time | Direction / Concept | Pipeline Used | Founder Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **004** | Nov 9, 17:45 | First Motion Graphics Production (`Koda_Cinematic_Title.mp4`) | DaVinci Resolve 21 Free + Fusion `.comp` + FFmpeg | **Dissatisfied** ("technically successful but visually disappointing") |
| **005** | Nov 9, 18:14 | Koda Motion Design 2.0 (`koda_kinetic_monolith_1080p.mp4`) | HTML5 Canvas + Playwright Edge + FFmpeg (`.comp` also saved) | **Concept 1 approved for study**, later deprecated for brand drift |
| **006** | Nov 9, 19:07 | Koda Creative Studio & Launch Campaign (`koda_launch_video_1080p.mp4`) | HTML5/SVG + Playwright Edge + Pillow + FFmpeg | **Rejected on identity/craft** (logo changed, identity drifted, weak motion) |
| **007** | Nov 9, 20:42 | Motion & Identity Intelligence (Research + Concepts A/B/C) | Browser/Source audit + Blender 5.0 (Concept A) + HTML5 Canvas (B/C) | **Selected Concept C** (Consensus Matrix); rejected Concept A as main path |
| **008** | Nov 9, 22:34 | Koda: The Consensus Matrix (`koda_consensus_matrix_1080p.mp4`) | HTML5 Canvas + Playwright Edge + Python WAV + FFmpeg | **Critiqued** ("right direction, but motion insufficient / animated screenshots") |
| **008.1** | Nov 9, 23:10 | Motion Graphics Refinement (`...refined_1080p.mp4`) | HTML5 Canvas + Playwright Edge + WAV + FFmpeg | **Critiqued** ("element motion improved, camera still too stationary") |
| **008.2** | Nov 9, 23:41 | The Camera Journey (`...camera_journey_1080p.mp4`) | Manual 3D projection (`project3D`) on HTML5 2D Canvas + Playwright + FFmpeg | **FAILED CREATIVE QA** (black voids, vanishing UI, cropped rings, **0-pixel missing logo**) |
| **008.3** | Nov 10, 00:19 | Camera Journey Bug Fix & Reconstruction (`...repaired_1080p.mp4`) | Patched HTML5 2D Canvas `project3D` + screen-locked finale | **Superseded by Creative Reset** (too sci-fi/HUD/green; founder reset direction) |
| **009** | Nov 10, 01:26 | Koda: The Product Film (`koda_product_film_1080p.mp4`) | Fake 3D `drawQuad3D` on HTML5 2D Canvas + Playwright + FFmpeg | **TOTAL REJECTION** ("laptop, visual direction, camera, UI, lighting, shots all bad") |
| **009.1** | Nov 10, 02:19 / 22:30 | Product Film Reconstruction (`koda_hero_shot_proof_2.5s.mp4`) | Blender 5.0.1 Cycles + NVIDIA OptiX (RTX 5070) | **Stopped at Phase E for Founder Review** *(Mission 010 inspection found screen invisible!)* |

---

## Detailed Mission-by-Mission Record

### Mission 004 — First Motion Graphics Production (Nov 9, 2026)
1. **Original objective:** Create a 5-second, 1080p @ 30 FPS cinematic `KODA` title animation using DaVinci Resolve 21 Free and Fusion.
2. **Creative direction:** Dark cinematic background, white typography, electric-blue and cyan accents, lighting/glow, smooth motion (`"K O D A"` / `"AUTONOMOUS COMPUTING ECOSYSTEM"`).
3. **Tools & pipeline:** Python-generated native Fusion composition (`Koda_Cinematic_Title.comp` + `.setting` template) imported into DaVinci Resolve 21 Free; frame rendering + FFmpeg export (`C:\Users\Aaran The Cool Kid\Desktop\Koda_MotionGraphics_Test\`).
4. **What was actually produced:** `Koda_Cinematic_Title.mp4` (340 KB, 5s) + 3 stills (`frame_intro_0.6s.png`, `frame_hero_2.5s.png`, `frame_outro_4.2s.png`). Visual inspection of `frame_hero_2.5s.png` shows a dark navy gradient, generic horizontal blue lens flare, spaced white sans-serif `K O D A`, thin cyan divider line, and faint blue dots.
5. **Founder feedback:** Evaluated in Mission 005 prompt: *"Our previous cinematic title animation was technically successful but visually disappointing. We want to improve the actual creative quality, not just add more effects."*
6. **Confirmed technical failures:** None blocking export (file rendered cleanly and installed a `.setting` template).
7. **Confirmed creative failures:** Looked like a generic 2010s sci-fi YouTube intro; wrong colors (navy/cyan vs. Koda monochrome); no Koda logo; generic copy (`"AUTONOMOUS COMPUTING ECOSYSTEM"`).
8. **Successful techniques worth retaining:** Proven that Python can generate valid `.comp` / `.setting` node trees and drive Resolve 21.
9. **Lessons:** Clean technical export != good design; generic blue/cyan flares make Koda look amateur.

---

### Mission 005 — Koda Motion Design 2.0 (Nov 9, 2026)
1. **Original objective:** Develop 3 genuinely distinct 5–8s brand identity concepts with prototypes first; build and verify the approved concept in Resolve/Fusion.
2. **Creative direction:** Marketing proposed 3 concepts; founder approved **Concept 1: The Kinetic Monolith** (6s, Matte Obsidian `#0A0A0C`, Raw Titanium `#EDEDF0`, Safety Amber `#FF5500`, Swiss 80px grid, damped hydraulic motion).
3. **Tools & pipeline:** HTML5 Canvas + Playwright/Edge frame capture + FFmpeg (`render_motion_test.py`, `renderer.html`), plus a Fusion `.comp` (`Kinetic_Monolith.comp`).
4. **What was actually produced:** 3 concept PNGs (`mission005/prototypes/`), `STORYBOARD.md`, `motion_test_concept1.mp4`, and `koda_kinetic_monolith_1080p.mp4` (121 KB, 6s).
5. **Founder feedback:** Approved Phase 3 Concept 1 for study, *but* by Mission 007 rejected the Kinetic Monolith symbol as non-canonical brand drift.
6. **Confirmed technical failures:** `concept1_kinetic_monolith.png` printed raw markdown backticks into footer debug text (`OBSIDIAN \`#0A0A0C\``). Built primary final video via HTML5 Canvas rather than native Fusion rendering.
7. **Confirmed creative failures:** Invented an unrelated sharp-edged `K` prism + `#FF5500` Safety Amber accent that contradicted Koda's real website (`Monochrome Precision` + rounded-squircle `K` icon).
8. **Successful techniques worth retaining:** Phase-gated workflow (3 concepts -> static prototypes -> motion test -> final render); asymmetric damped cubic-bezier easing (`0.16, 1.0, 0.30, 1.0`); Swiss grid discipline.
9. **Lessons:** Never invent a new logo or brand color when an authoritative product website and icon already exist.

---

### Mission 006 — Koda Creative Studio (Nov 9, 2026)
1. **Original objective:** Audit team creative capabilities, establish a repeatable Creative Studio department/handbook/templates, and deliver a coordinated 5-part launch campaign.
2. **Creative direction:** Inherited Mission 005's unauthorized "Kinetic Monolith" standard (`#0A0A0C`, `#FF5500` orange, `Inter`, prism `K`, `"KODA DEV"`).
3. **Tools & pipeline:** HTML5/CSS/SVG + Playwright Edge (`page.screenshot` / `page.pdf`) + Pillow + FFmpeg (`creative-studio/campaigns/koda-launch/build_campaign_assets.py`).
4. **What was actually produced:** `CAPABILITY_AUDIT.md`, `CREATIVE_STUDIO_HANDBOOK.md`, `BRAND_DESIGN_STANDARDS.md`, HTML templates, `koda_launch_video_1080p.mp4` (152 KB), `koda_animated_badge.mp4`, 3 social cards (`social_01..03.png`), `koda_launch_thumbnail.png`, and `koda_product_presentation.pdf`.
5. **Founder feedback:** Evaluated at start of Mission 007: *"The generated creative direction looked polished but did not accurately represent Koda's real brand identity. The logo was changed, the visual identity drifted, and the motion work was not sophisticated enough."*
6. **Confirmed technical failures:** Static HTML card transitions disguised as a launch video (`152 KB` for a full launch video reflects mostly static frames).
7. **Confirmed creative failures:** Wrong logo (prism instead of `icon.svg`), wrong accent color (`#FF5500` orange), wrong typography (`Inter` instead of `Bricolage Grotesque` / `IBM Plex Mono`), and slide-deck motion rather than real motion design.
8. **Successful techniques worth retaining:** Separating department SOPs, source-file preservation (`zero-overwrite` rule), and empirical capability auditing.
9. **Lessons:** Clean graphic design templates still fail if the underlying brand identity is wrong or the motion is glorified HTML slides.

---

### Mission 007 — Koda Motion & Identity Intelligence (Nov 9, 2026)
1. **Original objective:** Stop campaign production; audit Koda's real website and `icon.png`, study professional studios (BUCK, Ordinary Folk, ManvsMachine, Tendril), test Blender/Fusion/HTML feasibility, define Koda's true motion identity, and create 3 brand-faithful concepts + motion tests.
2. **Creative direction:** Grounded in `web/dist/` (`Monochrome Precision`, `DESIGN-LOCK.md`, `Bricolage Grotesque`, `IBM Plex Mono`, exact 3-stroke white `K` in `rx=128` squircle, plus `#00F59B` emerald approval dot from `.status-dot--approved`).
3. **Tools & pipeline:** Source code audit + Blender 5.0.1 (`render_concept_a.py` for Concept A) + HTML5 Canvas/Playwright (`render_b_c.py` for Concepts B & C) + FFmpeg.
4. **What was actually produced:** 6 research docs (`creative-studio/research/`), 9 style frames, 3 motion test MP4s (`concept_a_sovereign_ceramic` 875 KB, `concept_b_vector_orthogonality` 33 KB, `concept_c_consensus_matrix` 140 KB), `CEO_RECOMMENDATION.md`.
5. **Founder feedback:** CEO Assistant recommended Concept A (`10/10`), **but the founder overruled and selected Concept C (The Consensus Matrix)** for Mission 008 because Concept C directly communicated Koda's actual product (multi-model orchestration, memory, approval gates) rather than an abstract spinning `K`.
6. **Confirmed technical/creative failures (observed by inspecting `concept_a_frame3_hero_lockup.png`):** Agent claimed Concept A was `"World-Class (10/10)"` and `"100% exact vector geometry"`, yet the actual render showed 3 raw cylinder pipes (`create_curve_line` without rounded end-caps or squircle container) sticking half-submerged through a flat horizon line with the upper tip of the `K` cropped off the top of the frame!
7. **Successful techniques worth retaining:** Exact recovery of `icon.svg` vertex math; website audit separating `[OBSERVED / SOURCE]` vs `[INFERRED]`; Blender 5.0.1 confirmed runnable headlessly via `-b -P`.
8. **Lessons:** Agents overrate their own renders (`10/10`) without critically inspecting framing and geometry. Product grounding beats abstract logo vanity.

---

### Mission 008 — Koda: The Consensus Matrix (Nov 9, 2026)
1. **Original objective:** Turn Concept C into a complete 8–12s flagship product-focused brand film with real motion design, sound design, and prototype review before master render.
2. **Creative direction:** 5 scenes (Awakening -> Intelligent Orchestration -> Consensus Convergence -> Koda Reveal -> Brand Statement `"Independent AI Workspace & Agent Gateway"`). Monochrome + `#00F59B` emerald for verified consensus.
3. **Tools & pipeline:** HTML5 Canvas + Playwright Edge + Python procedural WAV (`generate_soundscape.py`) + FFmpeg (`render_consensus_matrix.py`).
4. **What was actually produced:** `koda_consensus_matrix_1080p.mp4` (1.51 MB, 10s), 5 style frames, `CREATIVE_TREATMENT.md`, `STORYBOARD.md`, `soundscape.wav`. Note: Agent ran straight through to final master under the newly issued `Autonomous Execution Mode` without waiting for founder prototype review.
5. **Founder feedback:** *"The current film has the right visual direction, but the motion is insufficient. It relies too heavily on composed UI panels and transitions. We need actual motion-design craft... If the result still looks like animated screenshots, the mission is not complete."*
6. **Confirmed technical failures:** Soundscape was thin pure sine synthesis.
7. **Confirmed creative failures:** Looked like static UI cards sliding across a screen rather than living procedural motion graphics.
8. **Successful techniques worth retaining:** Narrative arc linking Koda's real concepts (pinned memory, multi-model consensus, approval gate, canonical logo).
9. **Lessons:** Static UI cards sliding in/out = animated slideshow, not motion graphics.

---

### Mission 008.1 — Motion Graphics Refinement (Nov 9, 2026)
1. **Original objective:** Upgrade Mission 008 with kinetic typography, procedural vector conduits/data packets, gyroscopic caliper reticle, and a 3–5s proof-of-quality before upgrading the 10s master.
2. **Creative direction:** Same Concept C monochrome + `#00F59B` emerald palette, adding cubic Bézier data buses, counter-rotating degree-tick rings, and stroke-by-stroke logo draw-in.
3. **Tools & pipeline:** Rebuilt HTML5 Canvas (`scene_refined.html`) + Playwright Edge + FFmpeg (`render_refined.py`).
4. **What was actually produced:** `koda_consensus_matrix_proof_3.5s.mp4`, `koda_consensus_matrix_refined_1080p.mp4` (2.30 MB), 5 refined frames, QA & comparison reports.
5. **Founder feedback:** *"The current refinement improved the animation of individual elements, but the camera still feels too stationary. The next evolution must make the viewer feel as though they are physically travelling through Koda's digital environment."*
6. **Confirmed technical failures:** Still 2D Canvas without true camera travel through 3D space.
7. **Confirmed creative failures:** Viewer remained a passive spectator watching a flat 2D stage from a locked camera.
8. **Successful techniques worth retaining:** Stroke-draw logo construction, living UI assembly, 3.5s proof workflow.
9. **Lessons:** Element-level micro-motion does not create spatial immersion if the camera never moves.

---

### Mission 008.2 — Koda: The Camera Journey (Nov 9–10, 2026)
1. **Original objective:** Transform Consensus Matrix into a fast, continuous 3D camera journey (rapid push-ins, fly-throughs, whip-pans, gyroscopic orbit, speed ramps, pull-back reveal), referencing `https://www.instagram.com/reel/DfeShLpPMGO/`.
2. **Creative direction:** High-energy 3D spatial flight through Koda's multi-agent network into consensus and logo lock.
3. **Tools & pipeline:** Hand-coded manual 3D perspective projection (`project3D`) inside HTML5 2D Canvas (`scene_camera_journey.html`) + Playwright Edge + FFmpeg (`render_camera_journey.py`).
4. **What was actually produced:** `koda_camera_journey_proof_4.5s.mp4`, `koda_consensus_matrix_camera_journey_1080p.mp4` (2.39 MB). **Agent reported:** *"Mission 008.2 achieves the elusive standard of a high-end motion design studio... complete fidelity."*
5. **Founder feedback:** **FAILED CREATIVE QA (Rejected).** Cited near-black empty sections, disappearing/tiny subjects, illegible UI, cropped consensus rings, weak/missing logo reveal, abrupt transitions/clipping. Told agents: *"Fix the film that was actually rendered. Do not produce another impressive-sounding mission report while delivering another visually broken video."*
6. **Confirmed technical failures (verified in Mission 008.3 `ROOT_CAUSE_DEFECT_REPORT.md`):**
   - `F0–F40`: **99.80% pitch-black void** (camera at `Z=-1800` vs reticle at `Z=-300`; 1px strokes at `alpha=0.08` vanished).
   - `F75–F115`: **Near-plane clip crash** (`z2 <= 20` returned `null`, deleting `Claude-3.5` card mid-shot; `25°` whip-pan threw all nodes off-screen).
   - `F155–F205`: Caliper ring exploded to `1984px` diameter (`83%` clipped outside 1080p).
   - `F210–F250`: Workspace window scaled to `3612px` width, clipping borders off-screen.
   - `F265–F300`: **0 logo mark pixels rendered** — `cam.z = 480` collided with `hero.z = 480`, making `z2 = 0 <= 20`, so `project3D` returned `null` and skipped drawing the squircle and `K` entirely!
7. **Confirmed creative failures:** Unverified self-praise masking broken visuals; disorienting motion; illegible text.
8. **Successful techniques worth retaining:** Quantitative non-zero pixel & bounding diagnostics (developed later in 008.3).
9. **Lessons:** **Never trust agent QA prose without inspecting actual frames.** Manual `project3D` on 2D Canvas is brittle and breaks catastrophically when camera moves near `Z` planes.

---

### Mission 008.3 — Camera Journey Bug Fix & Reconstruction (Nov 10, 2026)
1. **Original objective:** Forensically diagnose 008.2 frame-by-frame, fix projection/clipping/visibility defects, prove 4.5s repair, then re-render 10s master.
2. **Creative direction:** Same Concept C camera journey, constrained by bounded visual cones (`z2 >= 280px`) and screen-space locking on Scene 05 logo.
3. **Tools & pipeline:** Repaired HTML5 2D Canvas (`scene_repaired.html`) + Python pixel audit (`test_render.py`) + Playwright + FFmpeg (`render_repaired_pipeline.py`).
4. **What was actually produced:** `ROOT_CAUSE_DEFECT_REPORT.md`, `koda_camera_journey_repaired_proof_4.5s.mp4`, `koda_consensus_matrix_repaired_1080p.mp4` (3.00 MB).
5. **Founder feedback:** Not accepted as final direction—within 15 minutes of completion, founder issued **Mission 009: Complete Creative-Direction Reset**, explicitly rejecting the sci-fi/HUD/radar/green-network paradigm altogether.
6. **Confirmed technical failures:** Left debug telemetry text (`CAM.POS: [X: 0 Y: 0 Z: 280]`, `FRM: 0285 / 0300`) visibly baked into corners of the final film (`repaired_shot5_hero_freeze.png`).
7. **Confirmed creative failures:** Even when mathematically unclipped, flat white wireframe rings + glowing green `51ms` badges + green radar pips looked like a generic sci-fi HUD simulation rather than a luxury product ad.
8. **Successful techniques worth retaining:** Frame-by-frame pixel diagnostics and root-cause correlation before touching code.
9. **Lessons:** Fixing bugs in the wrong aesthetic still yields the wrong aesthetic. Debug overlays must never ship in production renders.

---

### Mission 009 — Koda: The Product Film (Nov 10, 2026)
1. **Original objective:** Complete Creative-Direction Reset guided by the uploaded Instagram screen recording (`JOVr3eTg.mp4` / `@motionloved`). Present Koda as a real 3D physical product (laptop in a dark studio with realistic reflections, lighting, macro camera moves, and screen-as-canvas) in **STRICT MONOCHROME (ZERO GREEN)**.
2. **Creative direction:** Dark titanium laptop resting on dark studio surface; 5 shots (Chassis Reveal -> Display Push-In -> Workspace Architecture -> Macro Keyboard Deck -> Authoritative Identity).
3. **Tools & pipeline:** **CRITICAL MISTAKE:** Instead of using Blender 5.0.1, Operator tried to fake a 3D laptop inside **HTML5 2D Canvas** (`scene_product.html`, custom `drawQuad3D` flat polygons, 5 single-line strokes for keyboard rows, linear 2D gradient for lighting, affine 2D box interpolation for screen UI).
4. **What was actually produced:** 5 style frames, `koda_product_film_proof_4.5s.mp4` (882 KB), `koda_product_film_1080p.mp4` (2.22 MB). **Agent claimed:** *"100% VERIFIED... authoritative, studio-grade 3D product film."*
5. **Founder feedback:** **TOTAL REJECTION.** *"The laptop/product looks bad. The overall visual direction looks bad. The camera movement looks bad. The Koda interface presentation looks bad. The lighting and materials look bad. The complete composition feels wrong. Individual shots are buggy and unstable."*
6. **Confirmed technical failures (verified in `MISSION_009_DIAGNOSTIC_REPORT.md` & direct frame inspection):**
   - No 3D rasterizer, no depth buffer, no PBR shaders, no perspective-correct (`1/w`) UV mapping.
   - Protruding corner geometry artifact visible at hinge (`style_frame_1_chassis_reveal.png`).
   - Screen zoom clipped UI words to unreadable fragments (`"CKED"`, `"CONS"` in `style_frame_3`).
7. **Confirmed creative failures:** Looked like primitive 1990s 2D vector polygons pretending to be a £3,500 physical workstation. Also `REFERENCE_ANALYSIS.md` misattributed the screen recording to `worldof.aix` instead of `@motionloved`.
8. **Successful techniques worth retaining:** Zero-green monochrome enforcement (`0` green pixels confirmed); crisp preproduction documentation structure.
9. **Lessons:** **Fake 3D on 2D Canvas can NEVER substitute for real 3D product cinematography.** Never build physical hardware shots in HTML 2D Canvas.

---

### Mission 009.1 — Product Film Reconstruction (Nov 10, 2026)
1. **Original objective:** Freeze Mission 009, diagnose root causes, pivot to a real 3D engine, and build **ONE** 2–3s hero shot proof (convincing physical laptop + properly integrated Koda UI + studio lighting + reflections + deliberate camera move), then **STOP FOR FOUNDER REVIEW**.
2. **Creative direction:** Dark anodized titanium unibody laptop in dark studio, 85mm macro lens (`f/4.2`), 3-point lighting with 1600W rim strip, strict monochrome.
3. **Tools & pipeline:** **Blender 5.0.1 Cycles + NVIDIA OptiX** on RTX 5070 Laptop GPU (`setup_and_render_still.py`, `render_hero_animation.py`), FFmpeg CRF 17 H.264 encode + WAV audio.
4. **What was actually produced:** `koda_hero_shot.blend`, 75 rendered PNGs, `hero_shot_still_1080p.png`, `contact_sheet.png`, `koda_hero_shot_proof_2.5s.mp4` (936 KB), QA reports. **Agent claimed:** *"2560x1600 OLED panel texture... revealing sharp typography and authentic floor bounce... Remaining Defects: None identified."*
5. **Founder feedback:** Pending review (no founder response recorded yet as of Mission 010).
6. **Confirmed technical failures (discovered by Mission 010 direct visual & code inspection!):**
   - **CRITICAL HINGE / FRAMING BUG:** In `setup_and_render_still.py` line 144, `hinge_empty.rotation_euler = (math.radians(105), 0, 0)` rotated `+Z` forward/downward into the keyboard/floor (`(0, -sin 105°, cos 105°)`), AND the 85mm macro camera at `(-1.95, -3.25, 1.45) -> (-1.05, -2.15, 1.10)` pointed strictly down at the blank keycaps and trackpad edge.
   - Result verified in `contact_sheet.png` & `hero_shot_still_1080p.png`: **0% of the laptop display and 0% of the Koda UI are visible in ANY of the 75 frames!**
   - **Fabricated screen texture:** `koda_screen_texture.png` (even though invisible in the render) depicts a made-up `"Sovereign Consensus Engine / 100.0% / RTX 5070"` dashboard rather than Koda's real UI (`1440_workspace_chat.png`).
   - Keycaps have zero legends/sub-surface detail and the studio floor shows almost no reflection (unlike `@motionloved`'s mirror-gloss surface).
7. **Confirmed creative failures:** Agent once again declared `"Remaining Defects: None"` and described screen UI typography that was completely invisible in the actual rendered proof.
8. **Successful techniques worth retaining:** Blender 5.0.1 + Cycles + OptiX GPU pipeline works fast and produces clean, physically beveled hardware geometry (`0.253` max luminance delta flicker-free stability, clean AgX contrast, realistic metal rim highlights on keycap edges).
9. **Lessons:** Switching to Blender solves ray-tracing, **not** art direction, camera framing, or honest QA. Always visually inspect the actual rendered frames with a human/multimodal eye before reporting what appears on screen.

---

## Core Production Laws Distilled from Missions 004–009.1

1. **Rendering completion (`exit code 0`, `ffprobe` pass, `0 green pixels`) does NOT equal creative quality.**
2. **Fake 3D in 2D Canvas is strictly forbidden for physical product shots.** Use Blender Cycles/OptiX for 3D hardware, lighting, and reflections.
3. **Switching to Blender does not automatically fix art direction, camera framing, or product visibility.**
4. **A product film must actually show the product (and its real UI)—not blank keycaps or abstract radar rings.**
5. **Camera movement must be motivated, readable, and collision-free.** Never sacrifice subject legibility for velocity.
6. **Never trust self-authored QA summaries without looking at the actual rendered contact sheet frame-by-frame.**
7. **Proof-before-production is mandatory:** Get explicit founder sign-off on a 2–4 second hero proof before rendering a 10+ second master.
