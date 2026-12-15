-- Stores a hash of the backer's IP with the agreement they signed.
-- Safe to run more than once. The raw address is not saved.

alter table public.agreement_acceptances
  add column if not exists ip_hash text,
  add column if not exists signer_email text;
