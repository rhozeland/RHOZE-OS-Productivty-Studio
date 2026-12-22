DROP POLICY IF EXISTS packages_public_read ON public.sponsorship_packages;
CREATE POLICY packages_read_visible_pitch ON public.sponsorship_packages
  FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.pitches
    WHERE pitches.id = sponsorship_packages.pitch_id
      AND (pitches.status = ANY (ARRAY['live'::text, 'funded'::text, 'missed'::text])
           OR pitches.creator_id = (SELECT auth.uid()))
  ));

DROP POLICY IF EXISTS agreement_public_read ON public.agreement_versions;
CREATE POLICY agreement_read_published ON public.agreement_versions
  FOR SELECT TO anon, authenticated
  USING (published_at <= now());