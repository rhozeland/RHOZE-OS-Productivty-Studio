CREATE OR REPLACE FUNCTION public.is_public_smartboard_file(_file_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.smartboards sb
    WHERE sb.is_public = true
      AND sb.id::text = split_part(_file_path, '/', 1)
      AND (
        right(split_part(coalesce(sb.background_url, ''), '?', 1), length('/smartboard-files/' || _file_path))
          = '/smartboard-files/' || _file_path
        OR EXISTS (
          SELECT 1
          FROM public.smartboard_items si
          WHERE si.smartboard_id = sb.id
            AND si.file_url IS NOT NULL
            AND right(split_part(si.file_url, '?', 1), length('/smartboard-files/' || _file_path))
              = '/smartboard-files/' || _file_path
        )
      )
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_public_smartboard_file(text) FROM public;
GRANT EXECUTE ON FUNCTION public.is_public_smartboard_file(text) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Guests can view files on public smartboards" ON storage.objects;

CREATE POLICY "Guests can view files shown on public smartboards"
  ON storage.objects FOR SELECT TO anon
  USING (
    bucket_id = 'smartboard-files'
    AND (select public.is_public_smartboard_file(name))
  );