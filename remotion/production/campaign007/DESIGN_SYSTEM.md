# KODA CREATIVE ENGINE — CAMPAIGN 007
## DESIGN SYSTEM & MOTION STANDARDS

### 1. COLOR TOKENS
- `BACKGROUND`: `#0A0A0C` (Matte Obsidian)
- `SURFACE`: `#121216` (Deep Charcoal Card)
- `SURFACE_BORDER`: `rgba(255, 255, 255, 0.14)`
- `ACCENT_AMBER`: `#FF5500` (Safety Amber / Orange Accent)
- `ACCENT_AMBER_GLOW`: `rgba(255, 85, 0, 0.45)`
- `TITANIUM_PRIMARY`: `#EDEDF0` (Raw Titanium Face)
- `TITANIUM_SECONDARY`: `#A0A0A8` (Milled Bevel)
- `TITANIUM_DARK`: `#2A2A2E` (Shadow Bevel)
- `TEXT_PRIMARY`: `#FFFFFF` (Crisp White)
- `TEXT_MUTED`: `#8E8E93` (Technical Slate)
- `GRID_LINE`: `rgba(255, 255, 255, 0.03)`

### 2. TYPOGRAPHY HIERARCHY
- **Primary Display:** `Bricolage Grotesque`, weight 800, tight kerning (`-0.03em` to `-0.04em`)
- **Secondary Display:** `Bricolage Grotesque`, weight 600, medium tracking (`-0.01em` to `0.00em`)
- **Monospace & Telemetry:** `IBM Plex Mono`, weight 400 / 700, wide tracking (`0.15em` to `0.40em`)
- **Micro-Labels:** `IBM Plex Mono`, 11px uppercase, tracking `0.25em`

### 3. EASING CURVES & MATHEMATICAL PROFILES
- **Laser Scan / Fast Snap:** `CubicBezier(0.16, 1.0, 0.30, 1.0)`
- **Structural Heavy Mass / Docking:** `CubicBezier(0.22, 1.0, 0.36, 1.0)`
- **Typographic Expansion:** `CubicBezier(0.25, 1.0, 0.50, 1.0)`
- **Camera Drift:** Subtle linear or smooth quadratic slow-in/slow-out.
- **Strict Prohibition:** No spring bounce, no elastic oscillation, no cartoon squash-and-stretch.

### 4. ARCHITECTURAL ELEMENTS
- **Swiss 80px Grid:** Background raster alignment.
- **Crosshair Reticles:** 14px hairline ticks in four corners (`ch-tl`, `ch-tr`, `ch-bl`, `ch-br`) at 40px offsets.
- **Datum Line:** 1px horizontal laser with gradient falloff and amber core.
- **Titanium Monolith Prism:** Exact 3-part polygon geometry from Mission 005.
