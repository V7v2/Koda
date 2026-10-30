# KODA DESIGN LOCK — MONOCHROME PRECISION SYSTEM

**Status:** LOCKED & ACTIVE (DO NOT REVERT)  
**Effective Date:** October 31, 2026  
**Canonical Reference:** `web/dist/styles/koda.css`, `web/dist/components-test.html`, `web/dist/index.html`  
**Git Tag:** `black-ui-v1`

---

## 1. Design System Specification
The official visual system for Koda is the **Monochrome Precision** architecture.

- **Background:** Deep black (`#000000` / `rgba(0,0,0,1)`).
- **Panels & Cards:** Solid near-black (`#0a0a0a`) with a subtle 1px border at 35% white (`rgba(255, 255, 255, 0.35)`).
- **Typography:** **Bricolage Grotesque** (display headlines and high-hierarchy labels) paired with clean system sans and monospace for data identifiers.
- **Theme Support:** Supports both Dark (default) and Light mode via `[data-theme]` attribute on `<html>`. In Light mode, background is pure white (`#ffffff`) and panels are near-white (`#f7f7f8`) with refined dark borders.
- **Content Density:** Text-light, signal-dense. No oversized paragraphs, no muddy brown/cream palette, no decorative paper-grain or vintage textures.

---

## 2. Deprecation & Permanent Prohibition of "Logbook"
- The vintage cream/logbook/paper/kiln aesthetic is **permanently cancelled and deprecated**.
- Under no circumstances should `logbook.css`, vintage paper grain, typewriter styling, or muddy cream palettes be re-introduced or restored.
- Any future visual adjustments must modify the tokens within `web/dist/styles/koda.css`, never revert to legacy systems.

---

## 3. Stale-Asset Prevention & Release Hygiene
- In Go applications utilizing `//go:embed dist/*`, static web assets are compiled into the binary at build time.
- Modifying files in `web/dist/` does not change what an already-running server process serves.
- To prevent stale-asset serving:
  1. Always verify the active listening PID on target ports (`8420`, `8425`, etc.).
  2. Cache-busting queries (`?v=<timestamp>`) must be maintained on all stylesheet and script references in HTML files.
  3. Every binary rebuild must be verified against real computed styles in a browser before handing off to users or release freezes.

---

## 4. Preservation of Functional Capabilities
Visual refactorings must preserve all verified runtime capabilities:
- **Evidence Ledger:** Pinned memory and verifiable transaction log.
- **Permission Tier Badges & Explainer:** Autonomous vs. approval-gated actions.
- **Snapshot Integrity:** SHA-256 computation and `X-Koda-Snapshot-SHA256` validation.
- **Diagnostic Sandbox:** Guaranteed offline local execution fallback when cloud provider API keys are unconfigured.
