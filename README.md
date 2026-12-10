# Parallax — Multimodal Creative QA Studio

> **SJ Innovation AI Hackathon Q4-26** · Domain #9: *Multimodal & Real-Time AI Systems*

Parallax is a real-time multimodal Creative QA studio that fuses **exported campaign artwork** (`1080×1080`, `1080×1920`, `1080×1350`), **written client briefs**, and **live spoken mic feedback** in a single pass—catching copy/date mismatches, missing legal disclaimers, element overlap, awkward crops, and low-contrast typography before creatives reach the client.

## Key Capabilities

- **Mixed-Modality Input (`Image + Audio + Text`):** Drop `1–4` exported creatives, paste a written brief, and record a live microphone voice note (or upload an audio file).
- **2-Step Multimodal AI Agent (`@google/genai` · `gemini-2.5-flash`):**
  1. **Agent 1 — Constraint Synthesizer:** Transcribes spoken feedback and merges it with the written brief, prioritizing `[Voice Override]` updates automatically.
  2. **Agent 2 — Visual Frame Inspector:** Audits every creative against all synthesized rules and returns structured `PASS` / `FLAG` / `FAIL` cards, scores, and exact fixes.
- **Supabase Persistence (`qa_audits`):** Stores every inspection run, voice transcript, agent trace, and fix checklist in PostgreSQL.
- **1-Click Sample Frame & Handoff:** Includes an in-browser sample frame generator for instant testing and a copyable Fix Checklist for team handoffs.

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
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase Anon Key
3. **Create Supabase table:**
   Open your Supabase **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
4. **Run locally:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Deployment (Vercel)

1. Push this repository to your **SJ Innovation GitHub** workspace.
2. Import the repository in **Vercel**.
3. Add `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel **Project Settings → Environment Variables**.
4. Deploy.
