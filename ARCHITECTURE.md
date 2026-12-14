# Parallax — Architecture Overview

See exported diagrams: [`docs/architecture-diagram.png`](docs/architecture-diagram.png) · [`docs/architecture-diagram.pdf`](docs/architecture-diagram.pdf)

## System Flow

```mermaid
flowchart LR
    U["Designer / QA Reviewer"] -->|"1-4 Images or Videos + Brief + Mic Audio"| UI["Next.js Client (ParallaxStudio)"]
    UI -->|"POST /api/audit (JSON + Base64 media)"| API["Next.js Route Handler (/api/audit)"]
    API -->|"Step 1: Text + Audio inlineData"| A1["Agent 1: Constraint Synthesizer (gemini-4-hydrogen)"]
    A1 -->|"voiceTranscript + extractedRules[]"| A2["Agent 2: Visual Frame Inspector (gemini-4-hydrogen)"]
    API -->|"Step 2: Images / Video / 10-Frame Filmstrip + rules"| A2
    A2 -->|"Structured JSON (assetResults, overallStatus, fixChecklist)"| API
    API -->|"Insert Audit Record"| DB["Supabase PostgreSQL (public.qa_audits)"]
    API -->|"ParallaxAuditResponse"| UI
    UI -->|"GET /api/audits"| DB
```

## Components

1. **Multimodal Client (`src/components/ParallaxStudio.tsx`):**
   - Captures `1–4` image or video files (`PNG`/`JPG`/`WEBP`/`MP4`/`WEBM`/`MOV`), written brief text, and live microphone audio via the browser `MediaRecorder` API (or uploaded `.mp3`/`.wav`/`.webm`).
   - Videos `≤ 3 MB` (`MP4`/`WEBM`) are sent natively; videos `> 3 MB` automatically extract a 10-frame timestamped JPEG filmstrip in-browser (`<video>` + `<canvas>`) to stay within Vercel's 4.5 MB payload limit.
   - Includes click-to-preview Lightbox modal and `Ctrl + Enter` audit execution shortcut.
2. **Agent Pipeline (`src/lib/agent.ts`):**
   - Uses `@google/genai` (`GoogleGenAI`) with `gemini-4-hydrogen` (falling back to `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` on `503`/`429`/`404`) and strict `responseSchema` JSON output.
   - **Step 1 (`runConstraintSynthesizer`)** fuses audio + text streams and resolves spoken overrides.
   - **Step 2 (`runVisualFrameInspector`)** inspects all image/video/filmstrip frames against the synthesized rules across 5 categories: `Copy & Dates`, `Disclaimer`, `Layout & Overlap`, `Crop & Artifacts`, and `Contrast & Readability`.
3. **Persistence (`src/lib/supabase.ts`, `supabase/schema.sql`):**
   - Persists completed audits in `public.qa_audits` (with RLS + explicit `anon, authenticated` grants) and loads them in the Audit History tab via `GET /api/audits`.
