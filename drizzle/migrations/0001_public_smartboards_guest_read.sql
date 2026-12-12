CREATE POLICY "Guests can view public smartboards"
  ON public.smartboards FOR SELECT TO anon
  USING (is_public = true);

CREATE POLICY "Guests can view items on public smartboards"
  ON public.smartboard_items FOR SELECT TO anon
  USING (smartboard_id IN (SELECT id FROM public.smartboards WHERE is_public = true));

CREATE POLICY "Guests can view files on public smartboards"
  ON storage.objects FOR SELECT TO anon
  USING (
    bucket_id = 'smartboard-files'
    AND split_part(name, '/', 1) IN (SELECT id::text FROM public.smartboards WHERE is_public = true)
  );