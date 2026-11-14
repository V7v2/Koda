# PRODUCTION CAPABILITIES INVENTORY

**Audit Date:** November 10, 2026  
**Audited Machine:** Local Windows 11 Workstation (`quantumtech\aaran the cool kid`)  
**Policy:** Every item below is classified strictly by direct command/filesystem verification in this session, separated from agent claims and untested installs.

---

## 1. Hardware Specifications (Verified)

| Component | Verified Specification | Source / Command |
| :--- | :--- | :--- |
| **CPU** | Intel Core Ultra 9 275HX (24 cores / 24 logical processors) | `Win32_Processor` |
| **GPU** | **NVIDIA GeForce RTX 5070 Laptop GPU** (8,151 MiB total VRAM; ~5,170 MiB free during audit; Driver `617.42`) | `nvidia-smi` |
| **System RAM** | **31.46 GB** (~32 GB) | `Win32_ComputerSystem` |
| **Storage (`C:`)** | ~1,884.56 GB used / **~133.13 GB free** (~124 GiB) | `Get-PSDrive C` |

---

## 2. Software & Environment Classification

### A. Installed and Verified (Confirmed in This Session or Verified Working Outputs)

| Tool | Exact Version / Path | Verified Capabilities | Limitations |
| :--- | :--- | :--- | :--- |
| **Blender** | **5.0.1** (`C:\Program Files\Blender Foundation\Blender 5.0\blender.exe`) | Headless CLI rendering (`-b -P script.py`), Cycles ray-tracing + **NVIDIA OptiX GPU denoising/acceleration** verified on RTX 5070 in `mission009_1` (`75` frames 1080p rendered cleanly, AgX color management). | **Not in system PATH** (`blender` alone fails; must invoke full path). High-sample 4K animations will still take significant GPU time. |
| **FFmpeg / FFprobe** | **9.0.2** (`ffmpeg.exe`, `ffprobe.exe` in PATH, gyan.dev full build) | `libx264`, `libx265`, `libaom`, `libsvtav1`, `libvpx`, `nvenc`, `aac`, `whisper`, `libass`, `frei0r`, `faststart`, frame extraction, contact sheets. | CLI-only. |
| **Python** | **3.13.15** (`python` in PATH) | Installed packages verified: `PIL` (`Pillow 12.3.0`), `playwright`, `reportlab 5.0.1`, `openai 2.54.0`. | **Missing packages:** `numpy`, `scipy`, `cv2` (OpenCV), `moviepy`, `python-pptx`, `manim`, `remotion`, `torch`, `diffusers`, `anthropic`, `google.genai` are **NOT installed**. |
| **Playwright + Microsoft Edge** | Python `playwright.sync_api` (`channel="msedge"`) | Verified deterministic headless rendering of HTML5/CSS/SVG/Canvas frames, `page.pdf()`, and live web inspection. | Runs browser screenshot per frame (~10–30ms/frame latency); unsuitable for faking 3D hardware. |
| **Node.js** | **v24.16.0** (`node` in PATH) | JS syntax validation and local scripts. | `npm` **not found in PATH** during check (`[WinError 2]`). |
| **Go / Git** | `go1.27.0 windows/amd64`, `git 2.54.0.windows.1` | Building/testing Koda (`go test ./...`), repository inspection. | — |
| **Windows System Fonts** | `C:\Windows\Fonts` | Standard Windows fonts (`Arial`, `Segoe UI`, etc.) present. | **CRITICAL GAP:** `Bricolage Grotesque` and `IBM Plex Mono` are **NOT installed in Windows Fonts** (they exist only as `.woff2` inside `web/dist/fonts/`). |

### B. Installed, Partially Verified (Present on Disk, Not Full End-to-End Automated)

| Tool | Exact Version / Path | Status & Notes |
| :--- | :--- | :--- |
| **DaVinci Resolve Free** | **21.2.0.6** (`C:\Program Files\Blackmagic Design\DaVinci Resolve\Resolve.exe`) | **Free edition** (note `Fusion.exe` standalone does not exist). Python `.comp` / `.setting` template generation and GUI import were verified in Mission 004, **but headless CLI rendering without GUI is not supported in Free edition** (agents fell back to Playwright/FFmpeg in Missions 005–009). |

### C. Installed on Machine, Untested for Koda Production

| Tool / Asset | Verified Location | Notes & Status |
| :--- | :--- | :--- |
| **LTX Desktop** | `C:\Users\Aaran The Cool Kid\AppData\Local\Programs\LTX Desktop\LTX Desktop.exe` | Installed on disk; **NOT tested** in any mission. Capabilities, local weights, and CLI/API automation status are **UNKNOWN**. |
| **Diffusion Studio** | `C:\Users\Aaran The Cool Kid\AppData\Local\DiffusionStudio\Diffusion Studio.exe` | Installed on disk; **NOT tested** in any mission. Capabilities and automation status are **UNKNOWN**. |
| **MstyStudio** | `C:\Users\Aaran The Cool Kid\AppData\Local\MstyStudio\MstyStudio.exe` | Local LLM desktop client; untested for creative workflows. |
| **AppuBot Local TTS Models** | `C:\Users\Aaran The Cool Kid\AppData\Roaming\AppuBot\voice-models\` (`kokoro-1.0-en-int8`, `supertonic-3-int8`) | Verified on disk (~140MB+ ONNX voice models); untested for Koda voiceover workflows. |

### D. Reported by Agents Only (Unverified / Discrepancies)

- **Adobe After Effects / Premiere / Cinema 4D:** **NOT AVAILABLE** (`C:\Program Files\Adobe` does not exist).
- **External SaaS Integrations (Figma, Notion, Slack, GitHub via AppuBot `apps_*`):** **UNAVAILABLE / DISABLED** in Koda agent configs (`apps_off`).
- **Alembic/USD Blender-to-Resolve Interchange:** Mentioned in Mission 007 roadmap as missing; never tested.

### E. Broken / Not Available

- **CapCut Desktop:** Desktop shortcut `CapCut.lnk` points to `AppData\Local\CapCut\Apps\CapCut.exe`, which **does NOT exist** (`Test-Path == False`).
- **Blender standalone `blender` on PATH:** Not on PATH; always call `"C:\Program Files\Blender Foundation\Blender 5.0\blender.exe"`.
- **Paid plugins / stock sound libraries / `python-pptx` / `numpy` / `OpenCV`:** Not installed in global Python. (Sound effects in Missions 008–009.1 were synthesized via pure Python `math` + `wave` standard library scripts!)

---

## 3. Existing Project-Specific Reusable Assets, Fonts & Scripts

### Canonical Brand & Product Assets
- `web/dist/icon.svg` & `C:\Users\Aaran The Cool Kid\AppuBot\koda-ceo-assistant\creative-studio\assets\koda_authoritative_logo.png` — Canonical Koda logo (**APPROVED**).
- `web/dist/fonts/bricolage-grotesque-latin.woff2` — Canonical display font (**APPROVED**).
- `web/dist/fonts/IBMPlexMono-Regular.woff2`, `IBMPlexMono-Bold.woff2` — Canonical monospace font (**APPROVED**).
- `artifacts_verify/1440_*.png`, `artifacts_verify/390_*.png` — Real Koda product UI screenshots (**APPROVED** reference for real UI appearance, noting `1440_account_center_providers.png` reflects older BYOK copy).

### Reusable Scripts & Templates (Technical Patterns Only)
- **Blender 5.0 OptiX Headless Render Pattern:** `mission009_1/hero_shot/setup_and_render_still.py` & `render_hero_animation.py` (**EXPERIMENTAL / NEEDS FRAMING FIX** — Cycles + OptiX + AgX setup works cleanly and fast; laptop hinge math and camera framing must be fixed).
- **Playwright Edge Deterministic Frame Capture:** `mission008/repair/render_repaired_pipeline.py` — Clean pattern for rendering 2D UI/motion-graphics video textures (`1920×1080` or `2560×1600` MP4/PNG sequences) to feed onto a 3D Blender screen!
- **Pure-Python Sound Synthesis (`wave` + `math`):** `mission009/preproduction/generate_product_soundscape.py` — Works without `numpy`/`scipy`, though audio quality was thin (`T5` in `MISSION_009_DIAGNOSTIC_REPORT.md`); should be upgraded with richer layered synthesis or verified royalty-free Foley + FFmpeg mixing.
- **HTML Templates (`creative-studio/templates/*.html`):** Built during Mission 006 under deprecated `#FF5500` Kinetic Monolith branding; layout structure reusable only after re-theming to Monochrome Precision + canonical logo.

---

## 4. Recommended Production Workflow Given Verified Capabilities

The **highest-leverage, proven local pipeline** on this RTX 5070 machine is a **Hybrid 2D-to-3D Pipeline**:
1. **Screen & Motion-Graphics Canvas (`HTML5/CSS/SVG + Bricolage Grotesque + IBM Plex Mono + Playwright Edge`):** Render ultra-sharp, pixel-accurate Koda UI animations (`2560×1600` or `1920×1200` image sequence or MP4) at zero 3D distortion.
2. **Physical Studio Cinematography (`Blender 5.0.1 Cycles + NVIDIA OptiX + AgX`):** Model accurate physical hardware (beveled unibody chassis, real key legends, glass screen with emission + subtle Fresnel reflection, glossy dark studio tabletop for mirror reflection), map the pre-rendered UI sequence onto the OLED screen UV, light with motivated 3-point softbox/rim lights, and animate smooth physical camera moves.
3. **Finishing & Audio (`FFmpeg 9.0.2` / optional interactive `DaVinci Resolve 21.2 Free`):** Composite typography/title cards if needed, mix balanced stereo sound design (sub-bass + tactile mechanical/UI audio), encode H.264 High Profile CRF 15–17 `yuv420p` `+faststart`.
4. **Mandatory Contact-Sheet & Keyframe Inspection:** Extract contact sheets via `ffmpeg` and inspect actual PNGs visually before claiming any QA pass.
