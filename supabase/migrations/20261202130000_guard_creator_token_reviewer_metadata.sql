-- Keep reviewer metadata writable only from trusted server-side execution
-- contexts. SECURITY INVOKER is deliberate: a direct PostgREST request runs
-- as `authenticated`, while an authorized SECURITY DEFINER review RPC runs as
-- its privileged function owner. App-level admin status does not change the
-- effective database role of a direct table request.
CREATE OR REPLACE FUNCTION public.guard_creator_token_reviewer_metadata()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'authenticated' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.approved_at IS NOT NULL
         OR NEW.approved_by IS NOT NULL
         OR NEW.reject_reason IS NOT NULL THEN
        RAISE EXCEPTION 'Creator-token reviewer metadata is server controlled'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.reject_reason IS DISTINCT FROM OLD.reject_reason THEN
      RAISE EXCEPTION 'Creator-token reviewer metadata is server controlled'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_creator_token_reviewer_metadata()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER creator_tokens_guard_reviewer_metadata
  BEFORE INSERT OR UPDATE ON public.creator_tokens
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_creator_token_reviewer_metadata();
