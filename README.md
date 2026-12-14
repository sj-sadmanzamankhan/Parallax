# Parallax — Multimodal Creative QA Studio

> **SJ Innovation AI Hackathon Q4-26** · Domain #9: *Multimodal & Real-Time AI Systems*

Parallax is a real-time multimodal Creative QA studio that fuses **exported campaign artwork & videos** (`1080×1080`, `1080×1920`, `1080×1350`, `MP4`/`WEBM`/`MOV`), **written client briefs**, and **live spoken mic feedback** in a single pass—catching copy/date mismatches, missing legal disclaimers, element overlap, awkward crops, and low-contrast typography before creatives reach the client.

![Parallax Architecture Diagram](docs/architecture-diagram.png)

## Key Capabilities

- **Mixed-Modality Input (`Image / Video + Audio + Text`):** Drop `1–4` exported creatives (images or videos), paste a written brief, and record a live microphone voice note (or upload an audio file).
- **Vercel-Safe Hybrid Video QA:** Video clips `≤ 3 MB` (`MP4`/`WEBM`) are sent natively via `inlineData`; larger videos (`> 3 MB` or `.mov`) automatically extract a **10-frame timestamped filmstrip** in the browser so payloads stay well under Vercel's 4.5 MB limit.
- **2-Step Multimodal AI Agent (`@google/genai` · `gemini-4-hydrogen`):**
  1. **Agent 1 — Constraint Synthesizer:** Transcribes spoken feedback and merges it with the written brief, prioritizing `[Voice Override]` updates automatically.
  2. **Agent 2 — Visual Frame Inspector:** Audits every image, video, or 10-frame filmstrip against all synthesized rules and returns structured `PASS` / `FLAG` / `FAIL` cards, scores, and exact fixes.
  3. **Resilient Fallback:** Automatically falls back (`gemini-4-hydrogen` → `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite`) on transient `503`/`429` demand spikes.
- **Supabase Persistence (`qa_audits`):** Stores every inspection run, voice transcript, agent trace, and fix checklist in PostgreSQL with RLS + explicit table grants.
- **Studio UX:** Split-pane `Input | Output` playground, click-to-preview full-resolution Lightbox (with 10-frame filmstrip grid), `Ctrl + Enter` quick-run shortcut, and 1-click copyable Fix Checklist.

## Architecture Exports

- **PNG:** [`docs/architecture-diagram.png`](docs/architecture-diagram.png)
- **PDF:** [`docs/architecture-diagram.pdf`](docs/architecture-diagram.pdf)
- **Details:** [`ARCHITECTURE.md`](ARCHITECTURE.md)

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your keys:
   ```bash
   cp .env.example .env.local
   ```
   - `GEMINI_API_KEY` — Google AI Studio / Gemini API key
   - `NEXT_PUBLIC_SUPABASE_URL` — Supabase Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase Publishable / Anon Key
3. **Create Supabase table & grants:**
   Open your Supabase **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
4. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) (or `npm run dev -- -p 3001` if port 3000 is occupied).

## Deployment (Vercel)

1. Push this repository to your **SJ Innovation GitHub** workspace.
2. Import the repository in **Vercel**.
3. Add `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel **Project Settings → Environment Variables**.
4. Deploy.
