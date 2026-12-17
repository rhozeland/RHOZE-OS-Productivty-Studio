DROP POLICY "investments_own_insert" ON public.pitch_investments;
CREATE POLICY "investments_own_insert" ON public.pitch_investments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (select auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.account_details d
      WHERE d.user_id = (select auth.uid())
        AND d.account_type = 'investor'
        AND d.verification_status <> 'approved'
    )
  );