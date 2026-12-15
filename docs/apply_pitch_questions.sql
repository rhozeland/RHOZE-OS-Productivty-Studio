-- Questions asked from a deal room. The service role writes them.
create table if not exists public.pitch_questions (
  id uuid primary key default gen_random_uuid(),
  pitch_id uuid not null,
  asker_email text not null,
  question text not null,
  door text not null default 'brands',
  answer text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.pitch_questions enable row level security;
revoke all on public.pitch_questions from anon, authenticated;
