CREATE TABLE public.pitch_smartboards (pitch_id uuid NOT NULL REFERENCES public.pitches(id) ON DELETE CASCADE, smartboard_id uuid NOT NULL REFERENCES public.smartboards(id) ON DELETE CASCADE, linked_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(pitch_id,smartboard_id));
CREATE INDEX pitch_smartboards_board_idx ON public.pitch_smartboards(smartboard_id);
GRANT SELECT ON public.pitch_smartboards TO authenticated;
GRANT ALL ON public.pitch_smartboards TO service_role;
ALTER TABLE public.pitch_smartboards ENABLE ROW LEVEL SECURITY;
CREATE POLICY pitch_board_owner_read ON public.pitch_smartboards FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.pitches p WHERE p.id=pitch_id AND p.creator_id=auth.uid()));
CREATE OR REPLACE FUNCTION public.create_workspace_smartboard(_kind text,_project_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner_id uuid; project_title text; board_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to create a SmartBoard'; END IF;
 IF _kind='project' THEN SELECT user_id,title INTO owner_id,project_title FROM public.projects WHERE id=_project_id;
 ELSIF _kind='pitch' THEN SELECT creator_id,title INTO owner_id,project_title FROM public.pitches WHERE id=_project_id;
 ELSE RAISE EXCEPTION 'Save your project first'; END IF;
 IF owner_id IS NULL OR owner_id<>auth.uid() THEN RAISE EXCEPTION 'Only the creator can create this SmartBoard'; END IF;
 INSERT INTO public.smartboards(user_id,title,is_public) VALUES(auth.uid(),project_title || ' · Inspiration',false) RETURNING id INTO board_id;
 IF _kind='project' THEN INSERT INTO public.project_smartboards(project_id,smartboard_id,linked_by) VALUES(_project_id,board_id,auth.uid());
 ELSE INSERT INTO public.pitch_smartboards(pitch_id,smartboard_id,linked_by) VALUES(_project_id,board_id,auth.uid()); END IF;
 RETURN board_id;
END; $$;
REVOKE ALL ON FUNCTION public.create_workspace_smartboard(text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_workspace_smartboard(text,uuid) TO authenticated;