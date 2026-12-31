-- Rhoze points have no cash value.
-- Unapproved rewards stay pending. Nothing in this migration awards them.

-- Keep pending rows pending until an admin reviews them.
CREATE OR REPLACE FUNCTION public.guard_pending_reward_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- A new reward always starts pending. Auto-award is refused.
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    RETURN NEW;
  END IF;

  -- Only an admin review can leave pending.
  IF OLD.status = 'pending' AND NEW.status IS DISTINCT FROM 'pending' THEN
    IF NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Rewards stay pending until an admin reviews them.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_pending_reward_status ON public.pending_rewards;
CREATE TRIGGER trg_guard_pending_reward_status
BEFORE INSERT OR UPDATE ON public.pending_rewards
FOR EACH ROW
EXECUTE FUNCTION public.guard_pending_reward_status();

COMMENT ON TABLE public.pending_rewards IS
  'Rhoze points wait here until an admin approves them. Unapproved rows are never awarded automatically.';
