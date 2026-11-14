# CREATIVE QUALITY STANDARD

**Purpose:** Define the concrete craft, visual, technical, and QA standards that separate a professionally directed Koda film from generic AI-generated visuals or broken agent renders.

---

## 1. What Makes a Video Feel Professionally Handcrafted

1. **One Clear Idea Per Shot:** Never force five competing concepts, floating panels, and telemetry labels into one frame. Give the viewer one unmistakable focal point per beat.
2. **Physical Truth Before Effects:** If a shot features hardware (a laptop, glass, metallic chamfer), it must look physically solid—accurate proportions, clean bevels, real light falloff, contact shadows, and believable surface reflections.
3. **Intentional Negative Space (Not Empty Darkness):** `#000000` black must frame and elevate a bright, well-lit focal subject—never hide unfinished geometry or leave >90% of the frame unreadable (as happened in Mission 008.2).
4. **Value Contrast Without Hue:** In strict monochrome, visual drama comes from luminance range (deep `#000000` shadows, brushed metallic midtones, crisp `#FFFFFF` UI highlights) and alternating dark/high-key beats.

---

## 2. Craft Disciplines

### Composition
- Follow rule-of-thirds or intentional centered symmetry.
- Leave clean breathing margins (no clipped edges or cropped UI text like Mission 009's `"CKED"` / `"CONS"`).
- When framing a laptop in a studio (per `@motionloved` reference `JOVr3eTg.mp4`), keep both the **screen UI** and the **tabletop reflection** cleanly balanced in frame.

### Cinematography & Camera Movement
- **Motivated Motion Only:** Every push-in, orbit, or pan must reveal new product information or transition into a new beat. Never shake or whip the camera just to simulate excitement.
- **Physical Inertia & Easing:** Use smooth continuous curves (cubic/quartic deceleration, speed ramps with deliberate holds). Never use jagged piecewise jumps (`f <= 60`, `f <= 135`) or near-plane collisions (`z2 <= 0`).
- **Optical Realism:** Use realistic focal lengths (35–85mm), subtle depth of field (`f/2.8–f/5.6` equivalent) that keeps the focal subject razor-sharp, and real Blender motion blur rather than synthetic Canvas streak lines.

### Lighting & Materials
- **3-Point + Motivated Screen Light:** Grazing specular rim light to carve out hardware bevels and edges; soft overhead/key fill for form; **practical OLED screen emission** casting real bounce onto keycaps and reflective tabletops.
- **Tactile PBR Surfaces:** Brushed/anodized titanium (`Metallic 1.0`, `Roughness 0.20–0.28`), recessed keycaps (`Roughness 0.35–0.45`), glossy studio tabletop (`Roughness 0.04–0.08`), anti-reflective OLED glass (`Emission + subtle Glossy Fresnel`).

### Typography & Motion Design
- **Canonical Fonts Only:** `Bricolage Grotesque` for display/UI headlines; `IBM Plex Mono` for technical metadata. Verify fonts actually loaded (never silently fall back to Arial/Segoe UI!).
- **Damped Precision:** Front-loaded velocity with smooth long-tail settle (`cubic-bezier(0.16, 1.0, 0.30, 1.0)`). Zero cartoon elastic bounce.
- **Optical Stillness Holds:** End hero reveals and key statements with a 0.8–1.5s dead-still hold so the viewer can actually read and absorb Koda's identity.

### Editing & Transitions
- Alternate rhythmic pacing (fast 0.8–1.5s visual hits contrasted against calm 2–3s hero holds).
- Use motivated match cuts, scale pulls, or graphic wipes rather than generic cross-dissolves.

### Audio
- Pure math-sine drones sound thin and synthetic (`T5` failure in Mission 009).
- Layer warm filtered sub-bass weight (`35–60Hz`), crisp mechanical/tactile micro-clicks synced within 1–2 frames of visual locks, clean spatial ambience, and zero clipping (`peak <= -1.0 dBFS`, stereo 48kHz AAC).

---

## 3. Common AI-Looking & Agent-Render Failures to Eliminate

- Fake 3D drawn with flat 2D Canvas polygons (`drawQuad3D`).
- Single-line keyboard strokes or blank unlabelled keycap grids filmed without showing the screen.
- Decorative sci-fi HUDs, radar rings, glowing particle clouds, and `CAM.POS` debug text left on screen.
- Green, cyan, purple, or orange accents violating Koda's strict monochrome identity.
- Static HTML slides masquerading as motion design.
- Fabricated UI metrics (`"100.0% Consensus"`, `"+312%"`, `"RTX 5070"`) that do not represent real Koda features.

---

## 4. Mandatory Quality-Control (QC) Process

**No deliverable may be declared `VERIFIED` or presented as ready without passing ALL 4 gates in order:**

1. **Automated Technical Gate (`ffprobe` + script checks):**
   - Exact resolution (`1920×1080`), constant framerate (`30.000 FPS`), zero dropped/black frames, H.264 High Profile `yuv420p` `+faststart`, stereo audio present without clipping, **0 green/chromatic violation pixels**.
2. **Contact-Sheet Visual Audit (Human/Multimodal Eye Inspection):**
   - Extract a full-film contact sheet (`15–20` frames) AND key transition frames via `ffmpeg`.
   - **Visually inspect the PNGs** to verify:
     - Is the hero product (and Koda UI, if intended) actually visible and readable in frame?
     - Are fonts (`Bricolage Grotesque` / `IBM Plex Mono`) visibly rendered?
     - Is the canonical `K` squircle geometry exact?
     - Are there any clipping, z-fighting, flickering, or protruding corner artifacts?
3. **2–4 Second Hero Proof Gate (Founder Approval):**
   - Before rendering any full 10–20s film, deliver **one 2–4 second hero proof** (MP4 + still + contact sheet) and **STOP for explicit founder approval**.
4. **Honest Reporting Gate:**
   - Separate `VERIFIED` (directly observed), `REPORTED`, `UNVERIFIED`, and `FAILED/DEFECTS`. Never call a render "studio-grade" or "defect-free" while ignoring framing, UI, or aesthetic flaws.
