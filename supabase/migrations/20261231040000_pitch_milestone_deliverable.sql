-- Keep the imported milestone title and its deliverable as separate fields.
-- Safe to re-run.

alter table public.pitch_milestones add column if not exists deliverable text;
