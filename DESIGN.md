# DESIGN.md — Parallax

> Root-level design contract for **Parallax** (Multimodal Creative QA Studio).
> All UI, styling, and component edits must read and obey this file before touching code.

---

## 1. Brand Overview

- **Product:** Parallax — a real-time multimodal Creative QA studio that fuses exported campaign artwork, written client briefs, and live spoken voice overrides into structured defect audits and fix checklists.
- **Audience:** Performance creative directors, senior designers, and QA leads inspecting paid-social deliverables (`1080×1080`, `1080×1920`, `1080×1350`) under tight agency deadlines.
- **Feel:** A calibrated studio inspection instrument—calm, architectural, high-contrast, and free of decorative AI tropes. Every pixel earns its place by surfacing evidence, rule provenance, or defect severity.

---

## 2. Design Thesis

**Editorial instrument precision over decorative AI gloss:** strict 60-30-10 tonal discipline on a deep charcoal canvas, crisp 1px hairline partitions instead of soft drop shadows, tri-role typography separating display, UI, and tabular telemetry, and a single signal-vermilion accent reserved strictly for primary execution and live recording states.

---

## 3. Colors (60-30-10 Palette Ratio)

Refer to semantic token names in code, never arbitrary ad-hoc hex values.

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| **Canvas (60%)** | `--bg-canvas` | `#0B0D0E` | Primary viewport backdrop, recessed input wells |
| **Surface (30%)** | `--bg-surface` | `#121518` | Studio panels, inspection cards, header bar |
| **Elevated Surface** | `--bg-elevated` | `#181C20` | Hover states, active segmented tabs, table headers |
| **Hairline Border** | `--border-hairline` | `rgba(255, 255, 255, 0.08)` | 1px structural dividers, panel frames |
| **Strong Border** | `--border-strong` | `rgba(255, 255, 255, 0.16)` | Focused inputs, active asset frames |
| **Primary Ink** | `--text-primary` | `#F5F7F8` | Headlines, primary findings, active controls |
| **Secondary Ink** | `--text-secondary` | `#8B949E` | Labels, rule metadata, secondary copy |
| **Muted Ink** | `--text-muted` | `#5A636E` | Placeholders, timestamps, inactive telemetry |
| **Action Accent (10%)** | `--accent-signal` | `#FF5C35` | Primary CTA ("Run QA Inspection"), active mic indicator, `[Voice Override]` tag |
| **Status: Pass** | `--status-pass` | `#2EA043` | `PASS` verdict indicator & score >= 85 |
| **Status: Flag** | `--status-flag` | `#D29922` | `FLAG` verdict indicator & non-blocking warnings |
| **Status: Fail** | `--status-fail` | `#F85149` | `FAIL` verdict indicator & blocking compliance defects |

---

## 4. Typography (Tri-Role Pairing)

| Role | Font Family | Token | Weights | Size / Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Display / Headings** | `Space Grotesk` | `--font-display` | `500`, `600`, `700` | `18px–28px` / `1.2` | `-0.02em` | Studio header, section titles, verdict headers |
| **Body / UI** | `Geist` | `--font-sans` | `400`, `500`, `600` | `13px–14px` / `1.55` | `0.00em` | Briefs, findings, fix instructions, buttons (`max-w-[65ch]`) |
| **Data / Technical** | `Geist Mono` | `--font-mono` | `400`, `500`, `600` | `11px–12px` / `1.4` | `+0.03em` | Dimensions (`1080×1080`), ms timings, status codes, section indices |

---

## 5. Spacing & Composition

- **Grid & Shell:** Full-width top utility bar (`56px` height) with `max-w-[1440px]` centered studio workspace.
- **Asymmetric Split-Pane:** Desktop (`lg:grid-cols-12`) uses a `5:7` split — left column (`col-span-5`) for multimodal inputs (Campaign Frame, Artwork Strip, Brief, Voice Override) and right column (`col-span-7`) for the Evidence & Defect Inspector.
- **Spacing Scale:** `4px` base unit (`8px`, `12px`, `16px`, `20px`, `24px`, `32px`).
- **Radii:** Sharp architectural corners — `8px` (`rounded-lg`) for primary panels, `6px` (`rounded-md`) for inputs/buttons, `4px` (`rounded`) for status tags. Avoid `rounded-full` pill clutter except for `6px` status dots.
- **Elevation:** Flat physicality. Zero blurry drop shadows. Separation is achieved strictly through `--bg-canvas` vs `--bg-surface` contrast and `1px solid var(--border-hairline)`.

---

## 6. Components

- **Top Utility Bar:** Single-row `56px` bar. Left: geometric aperture mark + `PARALLAX` wordmark + `MULTIMODAL QA` mono tag. Right: compact connection telemetry (`GEMINI`, `SUPABASE`) + crisp segmented view switcher (`Inspector`, `History`, `Architecture`).
- **Buttons:**
  - *Primary CTA:* Solid `--text-primary` (`#F5F7F8`) or `--accent-signal` (`#FF5C35`) with crisp hover state and explicit `disabled` opacity (`0.45`). Never use gradient fills or neon outer glows.
  - *Secondary / Utility:* `1px solid var(--border-hairline)` on `--bg-surface`, transitioning to `--bg-elevated` on hover.
- **Status Tags:** Rectangular `rounded` (`4px`) mono badges with `1px` border and a `6px` square/circle status dot. No oversized glowing `rounded-full` pills.
- **Inputs & Textareas:** Recessed `--bg-canvas` background, `1px solid var(--border-hairline)`, sharp `--border-strong` focus ring.
- **Asset Cards:** Thumbnail with `object-cover`, bottom mono telemetry bar (`filename`, `W×H` in tabular-nums), and top-right remove button visible on hover/focus.

---

## 7. Dos and Don'ts

- **DO** enforce the 60-30-10 tonal ratio (`#0B0D0E` / `#121518` / `#FF5C35`).
- **DO** use `tabular-nums` for all scores (`85/100`), timings (`420ms`), and image dimensions (`1080×1080`).
- **DO** use direct domain verbs in microcopy (*"Run QA Inspection"*, *"Load Defect Sample"*, *"Record Voice Override"*, *"Copy Fix Checklist"*).
- **DON'T** use purple-to-indigo gradients, radial glow blobs, `backdrop-blur` glassmorphism cards, or neon button halos.
- **DON'T** use `Sparkles` or wand icons—use technical/instrument icons (`Aperture`, `Mic`, `Layers`, `Check`, `AlertTriangle`).
- **DON'T** write marketing fluff (*"seamless"*, *"next-gen"*, *"effortless"*, *"AI-powered magic"*).
- **DON'T** exceed two sans/display families plus one monospace family.

---

## 8. Motion

- **Principle:** Crisp, functional state transitions (`150ms cubic-bezier(0.2, 0, 0, 1)`) for hover, focus, and tab switching.
- **Recording State:** Subtle `animate-pulse` restricted solely to the `6px` red/signal recording dot—never pulse entire buttons or panels.
- **Respect `prefers-reduced-motion`:** Avoid decorative continuous animations.
