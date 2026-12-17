ALTER TABLE public.profiles DROP CONSTRAINT profiles_user_type_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_user_type_check
  CHECK (user_type = ANY (ARRAY['fan'::text, 'creator'::text, 'brand'::text, 'investor'::text]));

CREATE TABLE public.account_details (
  user_id uuid PRIMARY KEY,
  account_type text NOT NULL CHECK (account_type IN ('fan', 'brand', 'investor')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  onboarding_step integer NOT NULL DEFAULT 0,
  verification_status text NOT NULL DEFAULT 'not_submitted'
    CHECK (verification_status IN ('not_submitted', 'pending', 'approved', 'rejected')),
  verification_note text,
  verification_documents text[] NOT NULL DEFAULT '{}'::text[],
  verification_submitted_at timestamptz,
  verification_reviewed_at timestamptz,
  verification_reviewed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.account_details TO authenticated;
GRANT ALL ON public.account_details TO service_role;

ALTER TABLE public.account_details ENABLE ROW LEVEL SECURITY;

CREATE POLICY "account_details_select" ON public.account_details
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "account_details_insert_own" ON public.account_details
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "account_details_update" ON public.account_details
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)))
  WITH CHECK (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.guard_account_details()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_reviewer boolean := auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::public.app_role);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT is_reviewer THEN
      IF NEW.verification_status NOT IN ('not_submitted', 'pending') THEN
        RAISE EXCEPTION 'Verification status is set by Rhozeland review';
      END IF;
      NEW.verification_note := NULL;
      NEW.verification_reviewed_at := NULL;
      NEW.verification_reviewed_by := NULL;
    END IF;
    IF NEW.verification_status = 'pending' THEN
      NEW.verification_submitted_at := now();
    END IF;
  ELSE
    IF NOT is_reviewer THEN
      NEW.user_id := OLD.user_id;
      NEW.verification_note := OLD.verification_note;
      NEW.verification_reviewed_at := OLD.verification_reviewed_at;
      NEW.verification_reviewed_by := OLD.verification_reviewed_by;
      IF NEW.account_type IS DISTINCT FROM OLD.account_type THEN
        NEW.verification_status := 'not_submitted';
        NEW.verification_documents := '{}'::text[];
        NEW.verification_note := NULL;
        NEW.verification_submitted_at := NULL;
        NEW.verification_reviewed_at := NULL;
        NEW.verification_reviewed_by := NULL;
      ELSIF NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
        IF NOT (NEW.verification_status = 'pending' AND OLD.verification_status IN ('not_submitted', 'rejected')) THEN
          RAISE EXCEPTION 'Verification status is set by Rhozeland review';
        END IF;
        NEW.verification_submitted_at := now();
      ELSIF OLD.verification_status IN ('pending', 'approved') THEN
        NEW.verification_documents := OLD.verification_documents;
      END IF;
    ELSIF NEW.verification_status IS DISTINCT FROM OLD.verification_status
      AND NEW.verification_status IN ('approved', 'rejected') THEN
      NEW.verification_reviewed_at := now();
      NEW.verification_reviewed_by := auth.uid();
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER guard_account_details_trg
  BEFORE INSERT OR UPDATE ON public.account_details
  FOR EACH ROW EXECUTE FUNCTION public.guard_account_details();