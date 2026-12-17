CREATE POLICY "account_verification_owner_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'account-verification' AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "account_verification_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'account-verification' AND (
    (storage.foldername(name))[1] = (select auth.uid())::text
    OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
  ));

CREATE POLICY "account_verification_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'account-verification' AND (storage.foldername(name))[1] = (select auth.uid())::text);