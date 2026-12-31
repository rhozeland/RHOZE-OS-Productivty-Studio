-- Remember the last imported description so a refill can replace it only when the creator has not edited it.
-- Safe to re-run.

alter table public.pitches add column if not exists imported_summary_hash text;

-- Existing imported drafts have no stored hash. Treat the current description as the last import
-- so a later refill can refresh it if the creator has not changed it since this migration.
update public.pitches
set imported_summary_hash = encode(extensions.digest(convert_to(coalesce(summary, ''), 'UTF8'), 'sha256'), 'hex')
where imported_from = 'rhozeland'
  and imported_summary_hash is null;
