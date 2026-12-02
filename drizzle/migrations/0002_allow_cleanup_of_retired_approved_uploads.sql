CREATE OR REPLACE FUNCTION public.cleanup_orphaned_lecture_note_file(_file_path text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_caller uuid := (select auth.uid());
  v_is_admin boolean;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF _file_path IS NULL OR btrim(_file_path) = '' THEN
    RAISE EXCEPTION 'invalid_file_path' USING ERRCODE = '22023';
  END IF;

  v_is_admin := public.has_role(v_caller, 'admin'::public.app_role);
  IF NOT v_is_admin AND NOT EXISTS (
    SELECT 1
    FROM storage.objects o
    WHERE o.bucket_id = 'school_pdfs'
      AND o.name = _file_path
      AND o.owner_id::text = v_caller::text
  ) THEN
    RAISE EXCEPTION 'not_authorized_to_remove_file' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.lecture_notes ln WHERE ln.file_path = _file_path)
     OR EXISTS (SELECT 1 FROM public.past_questions pq WHERE pq.file_path = _file_path)
     OR EXISTS (
       SELECT 1 FROM public.community_uploads cu
       WHERE cu.file_path = _file_path AND cu.status <> 'approved'
     )
     OR EXISTS (SELECT 1 FROM public.standalone_documents sd WHERE sd.file_path = _file_path) THEN
    RETURN FALSE;
  END IF;

  DELETE FROM storage.objects o
  WHERE o.bucket_id = 'school_pdfs'
    AND o.name = _file_path
    AND (v_is_admin OR o.owner_id::text = v_caller::text);

  RETURN FOUND;
END;
$function$;