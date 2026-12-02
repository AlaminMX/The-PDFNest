CREATE OR REPLACE FUNCTION public.guard_profile_storage_usage()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_verified_update text := current_setting('pdfnest.storage_usage_update', true);
BEGIN
  IF NEW.total_storage_used IS DISTINCT FROM OLD.total_storage_used
     AND COALESCE(v_verified_update, '') <> 'verified'
     AND COALESCE((select auth.role()), '') <> 'service_role'
     AND NOT COALESCE(public.has_role((select auth.uid()), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Storage usage is managed automatically' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_profile_storage_usage() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_profile_storage_usage() TO service_role;

DROP TRIGGER IF EXISTS guard_profile_storage_usage ON public.profiles;
CREATE TRIGGER guard_profile_storage_usage
BEFORE UPDATE OF total_storage_used ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.guard_profile_storage_usage();

CREATE OR REPLACE FUNCTION public.update_user_storage(p_user_id uuid, p_size_delta bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_caller uuid := (select auth.uid());
  v_actual_usage bigint;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'invalid_user_id' USING ERRCODE = '22023';
  END IF;
  IF p_user_id IS DISTINCT FROM v_caller
     AND NOT public.has_role(v_caller, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'not_authorized_for_user' USING ERRCODE = '42501';
  END IF;

  WITH owned_objects AS (
    SELECT o.bucket_id, o.name
    FROM storage.objects o
    WHERE o.bucket_id = 'pdfs'
      AND o.owner_id::text = p_user_id::text

    UNION

    SELECT 'school_pdfs'::text, ln.file_path
    FROM public.lecture_notes ln
    WHERE ln.uploaded_by = p_user_id

    UNION

    SELECT 'school_pdfs'::text, cu.file_path
    FROM public.community_uploads cu
    WHERE cu.user_id = p_user_id

    UNION

    SELECT 'school_pdfs'::text, pq.file_path
    FROM public.past_questions pq
    WHERE pq.uploaded_by = p_user_id

    UNION

    SELECT 'project-files'::text, fyp.file_path
    FROM public.final_year_projects fyp
    WHERE fyp.user_id = p_user_id

    UNION

    SELECT 'pdf-thumbnails'::text, pf.thumbnail_url
    FROM public.pdf_files pf
    WHERE pf.user_id = p_user_id
      AND pf.thumbnail_url IS NOT NULL
  )
  SELECT COALESCE(SUM(
    CASE
      WHEN o.metadata->>'size' ~ '^[0-9]+$' THEN (o.metadata->>'size')::bigint
      ELSE 0
    END
  ), 0)::bigint
  INTO v_actual_usage
  FROM owned_objects owned
  JOIN storage.objects o
    ON o.bucket_id = owned.bucket_id
   AND o.name = owned.name
  WHERE o.owner_id::text = p_user_id::text;

  PERFORM pg_catalog.set_config('pdfnest.storage_usage_update', 'verified', true);
  UPDATE public.profiles
  SET total_storage_used = v_actual_usage
  WHERE id = p_user_id;
  PERFORM pg_catalog.set_config('pdfnest.storage_usage_update', '', true);
END;
$function$;