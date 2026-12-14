-- Parallax — Multimodal Creative QA Studio
-- Run this in your Supabase SQL Editor (https://supabase.com/dashboard)

create extension if not exists "pgcrypto";

create table if not exists public.qa_audits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_name text not null,
  brief_text text not null,
  voice_transcript text,
  asset_count integer not null default 1,
  overall_status text not null check (overall_status in ('PASS', 'FLAG', 'FAIL')),
  extracted_rules jsonb not null default '[]'::jsonb,
  asset_results jsonb not null default '[]'::jsonb,
  agent_trace jsonb not null default '[]'::jsonb,
  fix_checklist jsonb not null default '[]'::jsonb
);

-- Enable Row Level Security with permissive demo policies for hackathon evaluation
alter table public.qa_audits enable row level security;

drop policy if exists "Allow public read qa_audits" on public.qa_audits;
create policy "Allow public read qa_audits"
  on public.qa_audits for select
  using (true);

drop policy if exists "Allow public insert qa_audits" on public.qa_audits;
create policy "Allow public insert qa_audits"
  on public.qa_audits for insert
  with check (true);

-- Grant table privileges for publishable / anon API keys
grant usage on schema public to anon, authenticated;
grant select, insert on public.qa_audits to anon, authenticated;
