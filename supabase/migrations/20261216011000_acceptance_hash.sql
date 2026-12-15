-- Same statements as docs/apply_acceptance_hash.sql.

alter table public.agreement_acceptances
  add column if not exists ip_hash text,
  add column if not exists signer_email text;
