# KODA BRAND BIBLE

**Governing Status:** Canonical & Non-Negotiable  
**Canonical Sources Verified:**  
- `DESIGN-LOCK.md` (`black-ui-v1`, Oct 31, 2026)  
- `web/dist/icon.svg` and `C:\Users\Aaran The Cool Kid\AppuBot\koda-ceo-assistant\creative-studio\assets\koda_authoritative_logo.png`  
- `web/dist/styles/koda.css` and `web/dist/index.html`  
- Founder Directives in Missions 007, 009, 009.1, and 010 (Nov 9–10, 2026)

---

## 1. Brand Essence & Positioning

- **Name:** Koda (`kodadev.in`)
- **Tagline (verified on `web/dist/index.html`):** *"Your AI forgets. Koda keeps the notes."*
- **Category:** Managed AI Workspace & Governed Agent Execution Gateway
- **Voice & Personality:** Authoritative, calm, sober, engineered, sovereign, transparent. No startup hype, no "magic AI" language, no cartoon friendliness, no sci-fi cosplay.

---

## 2. Strict Monochrome Color System

For all video, motion graphics, 3D product films, and creative assets, Koda enforces **STRICT MONOCHROME ONLY**:

| Token / Role | Exact Value | Usage Rules |
| :--- | :--- | :--- |
| **Pure Black** | `#000000` | Primary studio void, background canvas |
| **Near-Black / Obsidian** | `#0A0A0A` | Studio surfaces, UI cards, hardware chassis base |
| **Pure White** | `#FFFFFF` | Canonical `K` mark, primary typography, key UI highlights |
| **Primary Text Ink (UI)** | `#E7E9EE` (in `koda.css`) | Readable light gray-white UI text |
| **Neutral / Muted Grays** | `#8B929E`, `#8E8E99`, `#A0A0A8`, `#141416` | Secondary metadata, hairline borders, depth separation, reflections |
| **Restrained Silver** | Metallic silver speculars | Hardware chamfers, bevel rim highlights, light glints only |

### ZERO GREEN RULE (CRITICAL)
**NO GREEN IN ANY SHADE.**
- **Zero** emerald (`#00F59B`), mint, forest green, lime, teal-green, or cyan-green.
- **Zero** green glow, green gradients, green lighting, green data streams, green particles, or green status dots in creative/video work.
- *Historical context:* Earlier Koda website CSS (`index.html` `.status-dot--approved`) and Mission 007/008 creative specs permitted `#00F59B` emerald exclusively for "approved/verified" dots. In **Mission 009, Mission 009.1, and Mission 010**, the founder explicitly banned all green from creative/video productions. Contrast must come strictly from **lighting, material response, depth, scale, opacity, and composition**—never hue.

### Other Forbidden Color Palettes
- **NO Safety Amber (`#FF5500`)** — introduced during Mission 005/006 "Kinetic Monolith" drift and deprecated after Mission 006.
- **NO Electric Blue / Cyan (`#00E1FF`, `#38BDF8`)** — used in rejected Mission 004 generic sci-fi title.
- **NO Logbook / Cream / Vintage Paper (`#F3EDE0`)** — permanently locked against reversion in `DESIGN-LOCK.md`.
- **NO Neon / Rainbow / Purple-Magenta AI Gradients.**

---

## 3. Canonical Logo Specification

The **only** authorized Koda logo is the geometric white **`K`** inside a rounded-square black container with a subtle perimeter hairline border.

### Authoritative Asset Files
- **Vector SVG:** `web/dist/icon.svg` (identical copy at `creative-studio/assets/koda_authoritative_logo.svg`)
- **Raster PNG:** `creative-studio/assets/koda_authoritative_logo.png` (512×512 RGBA, 18,738 bytes; identical copy at `web/dist/icon.png`)

### Exact Canonical SVG Geometry (`viewBox="0 0 512 512"`)
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="128" fill="#000000"/>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="none" stroke="#ffffff" stroke-width="8" stroke-opacity="0.3"/>
  <path d="M160 120 v272 M160 256 l192 -136 M208 224 l144 168" stroke="#ffffff" stroke-width="48" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>
```

### Geometric Proportions (Must Remain Exact)
1. **Outer Squircle Container:** `512 × 512`, corner radius `rx = 128` (`25%` of width), fill `#000000`.
2. **Inner Hairline Border:** `x=16, y=16, width=480, height=480, rx=112`, stroke `#FFFFFF`, `stroke-width=8`, `stroke-opacity=0.30`.
3. **The Three-Stroke `K`:**
   - Vertical stem: `(160, 120) -> (160, 392)`
   - Upper diagonal: `(160, 256) -> (352, 120)`
   - Lower leg: `(208, 224) -> (352, 392)`
   - Stroke: `#FFFFFF`, `stroke-width=48`, `stroke-linecap="round"`, `stroke-linejoin="round"`.

### Wordmark
- Lowercase **`koda`** rendered in **Bricolage Grotesque** bold, tight tracking (`-0.03em` to `-0.035em`), as used in `.site-nav__brand` on `web/dist/index.html`.

### Logo Prohibitions
- Never substitute the Mission 005 "Kinetic Monolith" sharp-edged prism `K` or chevron lockups.
- Never approximate or redraw the `K` with mismatched stroke weights, sharp square caps (caps are `round`), or altered vertex angles.
- Never omit the outer rounded-square hairline container when presenting the standalone app/brand mark.
- Never stretch, skew, or hide the mark behind heavy glows or clipped camera planes.

---

## 4. Typography System

Verified in `web/dist/styles/koda.css` and `web/dist/fonts/`:
1. **Display & UI Sans:** **`Bricolage Grotesque`** (`web/dist/fonts/bricolage-grotesque-latin.woff2`, weights 400–800). Expressive ink-traps, tight negative tracking (`-0.03em`).
2. **Technical / Telemetry / Code:** **`IBM Plex Mono`** (`web/dist/fonts/IBMPlexMono-Regular.woff2`, `IBMPlexMono-Bold.woff2`). Used for token counts, model identifiers, hashes, and restrained status pills.
3. **System Sans Fallback:** `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`.

> **Critical Production Warning:** Neither `Bricolage Grotesque` nor `IBM Plex Mono` is installed in `C:\Windows\Fonts`. Any HTML/Playwright render must explicitly load the `.woff2` files via `@font-face` (from `web/dist/fonts/`), and any Blender/Python/PIL/Resolve pipeline must explicitly load compatible font files or convert vector glyphs from HTML/SVG—otherwise it silently falls back to generic Arial/Segoe UI.

---

## 5. UI & Visual Language (`Monochrome Precision`)

Verified in `web/dist/styles/koda.css` and `artifacts_verify/1440_workspace_chat.png`:
- **Surfaces:** Pure black `#000000` canvas; `#0A0A0A` solid cards with crisp `1px` `rgba(255, 255, 255, 0.25–0.35)` borders (`border-radius: 16px` for panels, `9999px` pill radius for primary buttons and capability tags).
- **Light Mode:** Pure `#FFFFFF` canvas with `#F2F3F5` / `#FFFFFF` surfaces and subtle dark hairline borders (`rgba(0,0,0,0.12–0.16)`).
- **Zero Visual Clutter:** No HUD crosshairs, no radar rings, no floating diagnostic telemetry coordinates (`CAM.POS` stamps), no decorative particle fields, no blurred glassmorphism blobs.
