# DESIGN.md — Parallax

> Root-level design contract for **Parallax** (Multimodal Creative QA Studio).
> All UI, styling, and component edits must read and obey this file before touching code.

---

## 1. Brand Overview

- **Product:** Parallax — a multimodal Creative QA platform that audits exported campaign artwork against written client briefs and live spoken voice overrides, producing structured defect reports and fix checklists.
- **Audience:** Creative directors, performance designers, and QA leads reviewing paid-social deliverables (`1080×1080`, `1080×1920`, `1080×1350`) in high-tempo agency workflows.
- **Feel:** An S-grade light-mode SaaS workspace (inspired by Stripe Dashboard, Linear Light, Vercel, and Filestage)—bright, calm, high-trust, and effortlessly scannable. The uploaded creative artwork is the visual anchor; everything else is crisp typography, hairline structure, and clear evidence.

---

## 2. Design Thesis

**Daylight studio clarity over dark-mode AI theatrics:** a clean `#F7F8FA` alabaster canvas, `#FFFFFF` surface cards framed by `1px solid #E4E7EC` hairlines and subtle `0 1px 2px rgba(16, 24, 40, 0.04)` elevation, `Plus Jakarta Sans` + `IBM Plex Mono` typography, and restrained semantic color reserved strictly for verdicts and primary actions.

---

## 3. Colors (Light-Mode 60-30-10 Ratio)

Refer to semantic token names in code, never arbitrary ad-hoc hex values.

| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| **Canvas (60%)** | `--bg-canvas` | `#F7F8FA` | Primary page background |
| **Surface (30%)** | `--bg-surface` | `#FFFFFF` | Cards, top navigation bar, inspection panels |
| **Subtle Well** | `--bg-subtle` | `#F9FAFB` | Dropzone, recessed input wells, trace cards |
| **Hover Surface** | `--bg-hover` | `#F2F4F7` | Interactive row/button hover states |
| **Hairline Border** | `--border-hairline` | `#E4E7EC` | 1px card, header, and table dividers |
| **Strong Border** | `--border-strong` | `#D0D5DD` | Input borders, dashed dropzone, secondary buttons |
| **Primary Ink** | `--text-primary` | `#101828` | Headings, primary findings, active controls |
| **Secondary Ink** | `--text-secondary` | `#475467` | Labels, descriptions, secondary copy |
| **Muted Ink** | `--text-muted` | `#667085` | Placeholders, timestamps, inactive metadata |
| **Primary CTA** | `--accent-primary` | `#101828` | Primary execution button ("Run QA Audit") |
| **Interactive Accent (10%)** | `--accent-blue` | `#2563EB` | Focus rings, active indicators, voice override highlight |
| **Recording Signal** | `--accent-record` | `#DC2626` | Active mic recording dot & stop button |
| **Status: Pass** | `--status-pass-fg` / `--status-pass-bg` | `#067647` / `#ECFDF3` | `PASS` verdict & score >= 85 (`#ABEFC6` border) |
| **Status: Flag** | `--status-flag-fg` / `--status-flag-bg` | `#B54708` / `#FFFAEB` | `FLAG` verdict & warnings (`#FEDF89` border) |
| **Status: Fail** | `--status-fail-fg` / `--status-fail-bg` | `#B42318` / `#FEF3F2` | `FAIL` verdict & blocking defects (`#FECDCA` border) |

---

## 4. Typography

| Role | Font Family | Token | Weights | Size / Line-Height | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Display & UI** | `Plus Jakarta Sans` | `--font-sans` | `400`, `500`, `600`, `700` | `14px–24px` / `1.5` | `-0.02em` (headings), `0em` (body) | Headers (`16px–24px`), body/findings/inputs (`14px`), buttons (`13px–14px`) |
| **Technical / Telemetry** | `IBM Plex Mono` | `--font-ibm-mono` | `400`, `500`, `600` | `12px–13px` / `1.45` | `+0.01em` | Inline code & env snippets only (`supabase/schema.sql`, `.env.local`); UI telemetry uses `Plus Jakarta Sans` with `tabular-nums` |

---

## 5. Spacing & Composition

- **Header:** `56px` sticky white bar (`#FFFFFF`) with `1px solid #E4E7EC` bottom border.
- **Workspace Shell:** `max-w-[1440px]` centered container with `24px` (`px-6 py-6`) padding.
- **Asymmetric Split-Pane:** `lg:grid-cols-12` (`gap-6`) — left input rail (`col-span-5`) and right evidence & defect stage (`col-span-7`).
- **Radii:** `12px` (`rounded-xl`) for primary cards, `8px` (`rounded-lg`) for inputs/buttons/nested blocks, `6px` (`rounded-md`) for status badges.
- **Elevation:** Subtle crisp shadow `0 1px 2px rgba(16, 24, 40, 0.04)` paired with `1px solid var(--border-hairline)`.

---

## 6. Components

- **Primary Button:** Solid `--accent-primary` (`#101828`) with `#FFFFFF` text, `rounded-lg`, hover `#1D2939`, explicit `disabled:opacity-45`.
- **Secondary Button:** `#FFFFFF` background, `1px solid var(--border-strong)`, `--text-primary`, hover `--bg-subtle`.
- **Status Badges:** Crisp light-tinted pills (`--status-*-bg`, `1px` semantic border, `--status-*-fg` text, `6px` dot) in `IBM Plex Mono` `11px`.
- **Asset Thumbnails:** Light-framed cards with `object-cover` preview, click-to-zoom lightbox inspection modal, and clean mono footer (`filename`, `W×H`).
- **Voice Override Callout:** Subtle blue-tinted surface (`#EFF6FF`, `border-[#BFDBFE]`) separating spoken transcript from written brief rules.

---

## 7. Dos and Don'ts

- **DO** keep the interface in crisp, high-contrast light mode (`#F7F8FA` + `#FFFFFF`).
- **DO** use `tabular-nums` for scores (`85/100`), timings (`420ms`), and dimensions (`1080×1080`).
- **DO** let uploaded ad creatives stand out cleanly on neutral `#F9FAFB` frames.
- **DON'T** use `Space Grotesk`, `Geist Mono`, dark-mode neon glows, or `Sparkles` icons.
- **DON'T** use marketing fluff (*"seamless"*, *"next-gen"*, *"AI-powered magic"*).

---

## 8. Motion

- **Transitions:** Fast `150ms` ease transitions for hover, focus, and view switching.
- **Recording State:** Subtle pulse limited strictly to the `8px` `--accent-record` dot during active microphone capture.
