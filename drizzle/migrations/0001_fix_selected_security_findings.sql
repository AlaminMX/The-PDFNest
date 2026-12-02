CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_caller uuid := (select auth.uid());
BEGIN
  IF v_caller IS NULL OR _user_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF _user_id IS DISTINCT FROM v_caller
     AND NOT EXISTS (
       SELECT 1
       FROM public.user_roles ur
       WHERE ur.user_id = v_caller
         AND ur.role = 'admin'::public.app_role
     ) THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = _user_id
      AND ur.role = _role
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.rep_same_faculty(_user_id uuid, _dept_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_caller uuid := (select auth.uid());
BEGIN
  IF v_caller IS NULL OR _user_id IS NULL OR _dept_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF _user_id IS DISTINCT FROM v_caller
     AND NOT EXISTS (
       SELECT 1
       FROM public.user_roles ur
       WHERE ur.user_id = v_caller
         AND ur.role = 'admin'::public.app_role
     ) THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.departments home ON home.id = p.department_id
    JOIN public.departments target ON target.id = _dept_id
    WHERE p.id = _user_id
      AND home.faculty_id IS NOT NULL
      AND home.faculty_id = target.faculty_id
  );
END;
$function$;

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
     OR EXISTS (SELECT 1 FROM public.community_uploads cu WHERE cu.file_path = _file_path)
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
REVOKE ALL ON FUNCTION public.cleanup_orphaned_lecture_note_file(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cleanup_orphaned_lecture_note_file(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_duplicate_upload(p_file_hash text, p_file_name text, p_file_size bigint, p_course_id uuid)
RETURNS TABLE(id uuid, title text, original_file_name text, status text, created_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT cu.id, cu.title, cu.original_file_name, cu.status, cu.created_at
  FROM public.community_uploads cu
  WHERE (select auth.uid()) IS NOT NULL
    AND cu.course_id = p_course_id
    AND (
      (p_file_hash IS NOT NULL AND cu.file_hash = p_file_hash)
      OR (cu.original_file_name = p_file_name AND cu.file_size = p_file_size)
    )
    AND (
      cu.user_id = (select auth.uid())
      OR (select public.has_role((select auth.uid()), 'admin'::public.app_role))
      OR (
        (select public.has_role((select auth.uid()), 'rep'::public.app_role))
        AND EXISTS (
          SELECT 1
          FROM public.profiles p
          WHERE p.id = (select auth.uid())
            AND p.department_id = cu.department_id
        )
      )
      OR (
        cu.status = 'approved'
        AND (
          EXISTS (
            SELECT 1
            FROM public.lecture_notes ln
            JOIN public.courses c ON c.id = ln.course_id
            JOIN public.departments d ON d.id = c.department_id
            WHERE ln.file_path = cu.file_path
              AND c.status = 'approved'
              AND d.is_visible = true
          )
          OR EXISTS (
            SELECT 1
            FROM public.past_questions pq
            WHERE pq.file_path = cu.file_path
          )
        )
      )
    )
  LIMIT 5;
$function$;
REVOKE ALL ON FUNCTION public.check_duplicate_upload(text, text, bigint, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_duplicate_upload(text, text, bigint, uuid) TO authenticated, service_role;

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

  UPDATE public.profiles
  SET total_storage_used = v_actual_usage
  WHERE id = p_user_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.update_user_storage(uuid, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_user_storage(uuid, bigint) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rep_upload_lecture_note(_course_id uuid, _file_path text, _title text, _file_size bigint, _display_name text, _material_type text DEFAULT 'lecture_note'::text, _level integer DEFAULT NULL::integer)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_dept uuid;
  v_level integer;
  v_title text := btrim(coalesce(_title, ''));
  v_final_title text;
  v_counter int := 2;
  v_note_id uuid;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF v_title = '' THEN
    RAISE EXCEPTION 'title_required';
  END IF;

  SELECT department_id, level INTO v_dept, v_level
  FROM public.courses WHERE id = _course_id;
  IF v_dept IS NULL THEN
    RAISE EXCEPTION 'course_not_found';
  END IF;

  IF NOT (
    public.has_role(v_caller, 'admin'::public.app_role)
    OR (public.has_role(v_caller, 'rep'::public.app_role) AND public.rep_same_faculty(v_caller, v_dept))
  ) THEN
    RAISE EXCEPTION 'not_authorized_for_department';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects o
    WHERE o.bucket_id = 'school_pdfs'
      AND o.name = _file_path
      AND o.owner_id::text = v_caller::text
  ) THEN
    RAISE EXCEPTION 'uploaded_file_not_owned_by_caller' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_note_id
  FROM public.lecture_notes
  WHERE course_id = _course_id AND file_path = _file_path
  LIMIT 1;
  IF v_note_id IS NOT NULL THEN
    RETURN v_note_id;
  END IF;

  v_final_title := v_title;
  WHILE EXISTS (
    SELECT 1 FROM public.lecture_notes
    WHERE course_id = _course_id AND lower(title) = lower(v_final_title)
  ) LOOP
    v_final_title := v_title || ' {' || v_counter || '}';
    v_counter := v_counter + 1;
  END LOOP;

  INSERT INTO public.lecture_notes (
    course_id, uploaded_by, uploaded_by_display, title, file_path, file_size, material_type, level
  ) VALUES (
    _course_id, v_caller, coalesce(_display_name, 'Anonymous'), v_final_title,
    _file_path, _file_size, coalesce(_material_type, 'lecture_note'),
    coalesce(_level, v_level, 100)
  )
  RETURNING id INTO v_note_id;

  RETURN v_note_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.rep_copy_lecture_note(_source_note_id uuid, _target_dept_ids uuid[], _target_level integer, _target_semester text, _target_course_code text, _target_course_name text, _title_override text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_source public.lecture_notes%ROWTYPE;
  v_result jsonb := '[]'::jsonb;
  v_dept uuid;
  v_course_id uuid;
  v_existing uuid;
  v_title text;
  v_final_title text;
  v_counter int;
  v_note_id uuid;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF _target_semester NOT IN ('first','second') THEN
    RAISE EXCEPTION 'invalid_semester';
  END IF;

  SELECT * INTO v_source FROM public.lecture_notes WHERE id = _source_note_id;
  IF v_source.id IS NULL THEN
    RAISE EXCEPTION 'source_not_found';
  END IF;

  IF v_source.uploaded_by IS DISTINCT FROM v_caller
     AND NOT public.has_role(v_caller, 'admin'::public.app_role)
     AND NOT EXISTS (
       SELECT 1
       FROM public.courses c
       JOIN public.departments d ON d.id = c.department_id
       WHERE c.id = v_source.course_id
         AND c.status = 'approved'
         AND d.is_visible = true
     ) THEN
    RAISE EXCEPTION 'source_note_not_available' USING ERRCODE = '42501';
  END IF;

  v_title := btrim(coalesce(_title_override, v_source.title));

  FOREACH v_dept IN ARRAY _target_dept_ids LOOP
    BEGIN
      IF NOT (
        public.has_role(v_caller, 'admin'::public.app_role)
        OR (public.has_role(v_caller, 'rep'::public.app_role) AND public.rep_same_faculty(v_caller, v_dept))
      ) THEN
        v_result := v_result || jsonb_build_array(jsonb_build_object(
          'department_id', v_dept, 'status', 'failed', 'reason', 'not_authorized'
        ));
        CONTINUE;
      END IF;

      v_course_id := public.ensure_course(
        v_dept, _target_course_code, _target_course_name, _target_level, _target_semester, 0
      );

      SELECT id INTO v_existing
      FROM public.lecture_notes
      WHERE course_id = v_course_id AND file_path = v_source.file_path
      LIMIT 1;
      IF v_existing IS NOT NULL THEN
        v_result := v_result || jsonb_build_array(jsonb_build_object(
          'department_id', v_dept, 'status', 'skipped', 'reason', 'already_exists', 'note_id', v_existing
        ));
        CONTINUE;
      END IF;

      v_final_title := v_title;
      v_counter := 2;
      WHILE EXISTS (
        SELECT 1 FROM public.lecture_notes
        WHERE course_id = v_course_id AND lower(title) = lower(v_final_title)
      ) LOOP
        v_final_title := v_title || ' {' || v_counter || '}';
        v_counter := v_counter + 1;
      END LOOP;

      INSERT INTO public.lecture_notes (
        course_id, uploaded_by, uploaded_by_display, title, file_path, file_size, material_type, level
      ) VALUES (
        v_course_id, v_source.uploaded_by, v_source.uploaded_by_display, v_final_title,
        v_source.file_path, v_source.file_size, v_source.material_type, _target_level
      )
      RETURNING id INTO v_note_id;

      v_result := v_result || jsonb_build_array(jsonb_build_object(
        'department_id', v_dept, 'status', 'copied', 'note_id', v_note_id, 'course_id', v_course_id
      ));
    EXCEPTION WHEN OTHERS THEN
      v_result := v_result || jsonb_build_array(jsonb_build_object(
        'department_id', v_dept, 'status', 'failed', 'reason', SQLERRM
      ));
    END;
  END LOOP;

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_community_upload(p_upload_id uuid, p_reviewer_id uuid, p_note text DEFAULT NULL::text, p_title text DEFAULT NULL::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_upload RECORD;
  v_uploader_name text;
  v_course_level integer;
  v_final_title text;
BEGIN
  IF auth.uid() IS NULL OR p_reviewer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Reviewer identity does not match the session' USING ERRCODE = '42501';
  END IF;
  IF NOT (public.has_role(p_reviewer_id, 'admin'::public.app_role) OR public.has_role(p_reviewer_id, 'rep'::public.app_role)) THEN
    RAISE EXCEPTION 'Unauthorized: must be admin or rep';
  END IF;

  v_final_title := btrim(COALESCE(p_title, ''));
  IF v_final_title = '' THEN
    SELECT title INTO v_final_title FROM public.community_uploads WHERE id = p_upload_id;
    v_final_title := btrim(COALESCE(v_final_title, ''));
  END IF;
  IF v_final_title = '' THEN
    RAISE EXCEPTION 'Title is required';
  END IF;

  UPDATE public.community_uploads
  SET title = v_final_title,
      status = 'approved',
      reviewed_by = p_reviewer_id,
      review_note = p_note,
      reviewed_at = now()
  WHERE id = p_upload_id
    AND status = 'pending'
    AND course_id IS NOT NULL
    AND pq_course_id IS NULL
  RETURNING * INTO v_upload;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Upload not found or already reviewed';
  END IF;

  IF public.has_role(p_reviewer_id, 'rep'::public.app_role)
     AND NOT public.has_role(p_reviewer_id, 'admin'::public.app_role)
     AND v_upload.user_id = p_reviewer_id THEN
    RAISE EXCEPTION 'A representative cannot approve their own upload' USING ERRCODE = '42501';
  END IF;

  IF public.has_role(p_reviewer_id, 'rep'::public.app_role) AND NOT public.has_role(p_reviewer_id, 'admin'::public.app_role) THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE id = p_reviewer_id AND department_id = v_upload.department_id
    ) THEN
      RAISE EXCEPTION 'Rep can only approve uploads in their department';
    END IF;
  END IF;

  SELECT COALESCE(display_name, nickname, 'Anonymous') INTO v_uploader_name
  FROM public.profiles WHERE id = v_upload.user_id;

  SELECT level INTO v_course_level FROM public.courses WHERE id = v_upload.course_id;
  IF v_course_level IS NULL THEN
    v_course_level := COALESCE(v_upload.level, 100);
  END IF;

  INSERT INTO public.lecture_notes (
    course_id, uploaded_by, file_path, title, file_size,
    uploaded_by_display, material_type, level
  )
  SELECT v_upload.course_id, v_upload.user_id, v_upload.file_path,
    v_final_title, v_upload.file_size, v_uploader_name,
    COALESCE(v_upload.material_type, 'lecture_note'), v_course_level
  WHERE NOT EXISTS (
    SELECT 1 FROM public.lecture_notes ln
    WHERE ln.course_id = v_upload.course_id AND ln.file_path = v_upload.file_path
  );

  INSERT INTO public.contributor_points (user_id, total_points, approved_count, pending_count)
  VALUES (v_upload.user_id, 10, 1, -1)
  ON CONFLICT (user_id) DO UPDATE SET
    total_points = public.contributor_points.total_points + 10,
    approved_count = public.contributor_points.approved_count + 1,
    pending_count = GREATEST(0, public.contributor_points.pending_count - 1),
    updated_at = now();

  IF NOT EXISTS (
    SELECT 1 FROM public.contributor_badges WHERE user_id = v_upload.user_id AND badge_type = 'first_upload'
  ) THEN
    INSERT INTO public.contributor_badges (user_id, badge_type) VALUES (v_upload.user_id, 'first_upload');
  END IF;
  IF (SELECT approved_count FROM public.contributor_points WHERE user_id = v_upload.user_id) >= 5 THEN
    INSERT INTO public.contributor_badges (user_id, badge_type) VALUES (v_upload.user_id, 'course_helper')
    ON CONFLICT (user_id, badge_type) DO NOTHING;
  END IF;
  IF (
    SELECT COUNT(*) FROM public.community_uploads
    WHERE user_id = v_upload.user_id AND department_id = v_upload.department_id AND status = 'approved'
  ) >= 10 THEN
    INSERT INTO public.contributor_badges (user_id, badge_type) VALUES (v_upload.user_id, 'department_contributor')
    ON CONFLICT (user_id, badge_type) DO NOTHING;
  END IF;
  IF (SELECT approved_count FROM public.contributor_points WHERE user_id = v_upload.user_id) >= 25 THEN
    INSERT INTO public.contributor_badges (user_id, badge_type) VALUES (v_upload.user_id, 'top_contributor')
    ON CONFLICT (user_id, badge_type) DO NOTHING;
  END IF;

  INSERT INTO public.user_notifications (user_id, notification_type, department_id, title, message, metadata)
  VALUES (v_upload.user_id, 'upload_approved', v_upload.department_id, 'Upload Approved! 🎉',
    'Your material "' || v_final_title || '" is now live.',
    jsonb_build_object('title', v_final_title, 'note', COALESCE(p_note, '')));
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_pq_upload(p_upload_id uuid, p_reviewer_id uuid, p_note text DEFAULT NULL::text, p_title text DEFAULT NULL::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
DECLARE
  v_upload RECORD;
  v_uploader_name text;
  v_final_title text;
BEGIN
  IF auth.uid() IS NULL OR p_reviewer_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Reviewer identity does not match the session' USING ERRCODE = '42501';
  END IF;
  IF NOT (public.has_role(p_reviewer_id, 'admin'::public.app_role) OR public.has_role(p_reviewer_id, 'rep'::public.app_role)) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_final_title := btrim(COALESCE(p_title, ''));
  IF v_final_title = '' THEN
    SELECT title INTO v_final_title FROM public.community_uploads WHERE id = p_upload_id;
    v_final_title := btrim(COALESCE(v_final_title, ''));
  END IF;
  IF v_final_title = '' THEN
    RAISE EXCEPTION 'Title is required';
  END IF;

  UPDATE public.community_uploads
  SET title = v_final_title,
      status = 'approved',
      reviewed_by = p_reviewer_id,
      review_note = p_note,
      reviewed_at = now()
  WHERE id = p_upload_id
    AND status = 'pending'
    AND pq_course_id IS NOT NULL
  RETURNING * INTO v_upload;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Upload not found or already reviewed';
  END IF;

  IF public.has_role(p_reviewer_id, 'rep'::public.app_role)
     AND NOT public.has_role(p_reviewer_id, 'admin'::public.app_role)
     AND v_upload.user_id = p_reviewer_id THEN
    RAISE EXCEPTION 'A representative cannot approve their own upload' USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_role(p_reviewer_id, 'admin'::public.app_role) AND NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_reviewer_id AND department_id = v_upload.department_id
  ) THEN
    RAISE EXCEPTION 'Rep can only approve uploads in their department' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(display_name, nickname, 'Anonymous') INTO v_uploader_name
  FROM public.profiles WHERE id = v_upload.user_id;

  INSERT INTO public.past_questions (
    pq_course_id, uploaded_by, uploaded_by_display, file_path, title, file_size, material_type, level
  )
  SELECT v_upload.pq_course_id, v_upload.user_id, v_uploader_name, v_upload.file_path,
    v_final_title, v_upload.file_size, COALESCE(v_upload.material_type, 'exam'), v_upload.level
  WHERE NOT EXISTS (
    SELECT 1 FROM public.past_questions pq
    WHERE pq.pq_course_id = v_upload.pq_course_id AND pq.file_path = v_upload.file_path
  );

  INSERT INTO public.contributor_points (user_id, total_points, approved_count, pending_count)
  VALUES (v_upload.user_id, 10, 1, -1)
  ON CONFLICT (user_id) DO UPDATE SET
    total_points = public.contributor_points.total_points + 10,
    approved_count = public.contributor_points.approved_count + 1,
    pending_count = GREATEST(0, public.contributor_points.pending_count - 1),
    updated_at = now();

  IF NOT EXISTS (
    SELECT 1 FROM public.contributor_badges WHERE user_id = v_upload.user_id AND badge_type = 'first_upload'
  ) THEN
    INSERT INTO public.contributor_badges (user_id, badge_type) VALUES (v_upload.user_id, 'first_upload');
  END IF;

  INSERT INTO public.user_notifications (user_id, notification_type, title, message, metadata)
  VALUES (v_upload.user_id, 'upload_approved', 'Past Question Approved! 🎉',
    'Your past question "' || v_final_title || '" is now live.',
    jsonb_build_object('title', v_final_title, 'note', COALESCE(p_note, '')));
END;
$function$;

DROP POLICY IF EXISTS "Visitors can read published school materials" ON storage.objects;
CREATE POLICY "Visitors can read published school materials"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'school_pdfs'
  AND (
    EXISTS (
      SELECT 1
      FROM public.lecture_notes ln
      JOIN public.courses c ON c.id = ln.course_id
      JOIN public.departments d ON d.id = c.department_id
      WHERE ln.file_path = objects.name
        AND c.status = 'approved'
        AND d.is_visible = true
    )
    OR EXISTS (
      SELECT 1 FROM public.past_questions pq
      WHERE pq.file_path = objects.name
    )
    OR EXISTS (
      SELECT 1
      FROM public.standalone_documents sd
      JOIN public.departments d ON d.id = sd.department_id
      WHERE sd.file_path = objects.name
        AND d.is_visible = true
    )
  )
);
