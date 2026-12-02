DROP POLICY IF EXISTS "Anyone can view courses" ON public.courses;
CREATE POLICY "Anyone can view courses"
ON public.courses
FOR SELECT
TO anon, authenticated
USING (
  (
    status = 'approved'
    AND EXISTS (
      SELECT 1 FROM public.departments d
      WHERE d.id = courses.department_id AND d.is_visible = true
    )
  )
  OR suggested_by = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (
    (SELECT public.has_role((SELECT auth.uid()), 'rep'::public.app_role))
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.department_id = courses.department_id
    )
  )
);

DROP POLICY IF EXISTS "Anyone can view lecture notes" ON public.lecture_notes;
CREATE POLICY "Anyone can view lecture notes"
ON public.lecture_notes
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.courses c
    JOIN public.departments d ON d.id = c.department_id
    WHERE c.id = lecture_notes.course_id
      AND c.status = 'approved'
      AND d.is_visible = true
  )
  OR uploaded_by = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (
    (SELECT public.has_role((SELECT auth.uid()), 'rep'::public.app_role))
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.courses c ON c.department_id = p.department_id
      WHERE p.id = (SELECT auth.uid())
        AND c.id = lecture_notes.course_id
    )
  )
);

DROP POLICY IF EXISTS "Anyone can view pq_courses" ON public.pq_courses;
CREATE POLICY "Anyone can view pq_courses"
ON public.pq_courses
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.past_questions pq
    WHERE pq.pq_course_id = pq_courses.id
      AND (pq.material_type IS NULL OR pq.material_type IN ('exam', 'test', 'assignment'))
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

DROP POLICY IF EXISTS "Anyone can view past_questions" ON public.past_questions;
CREATE POLICY "Anyone can view past_questions"
ON public.past_questions
FOR SELECT
TO anon, authenticated
USING (
  material_type IS NULL
  OR material_type IN ('exam', 'test', 'assignment')
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

DROP POLICY IF EXISTS "Anyone can view standalone documents" ON public.standalone_documents;
CREATE POLICY "Anyone can view standalone documents"
ON public.standalone_documents
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.departments d
    WHERE d.id = standalone_documents.department_id AND d.is_visible = true
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

DROP POLICY IF EXISTS "Anyone can view timetable slots" ON public.course_timetable_slots;
CREATE POLICY "Anyone can view timetable slots"
ON public.course_timetable_slots
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.courses c
    JOIN public.departments d ON d.id = c.department_id
    WHERE c.id = course_timetable_slots.course_id
      AND c.status = 'approved'
      AND d.is_visible = true
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (
    (SELECT public.has_role((SELECT auth.uid()), 'rep'::public.app_role))
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.courses c ON c.department_id = p.department_id
      WHERE p.id = (SELECT auth.uid())
        AND c.id = course_timetable_slots.course_id
    )
  )
);

DROP POLICY IF EXISTS "Anyone authenticated can view badges" ON public.contributor_badges;
CREATE POLICY "Users and admins can view badges"
ON public.contributor_badges
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

DROP POLICY IF EXISTS "Anyone can view categories" ON public.department_categories;
CREATE POLICY "Anyone can view categories"
ON public.department_categories
FOR SELECT
TO anon, authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.departments d
    WHERE d.category_id = department_categories.id AND d.is_visible = true
  )
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
);

DROP POLICY IF EXISTS "Anyone can view app settings" ON public.app_settings;
CREATE POLICY "Public app settings are readable"
ON public.app_settings
FOR SELECT
TO anon, authenticated
USING (
  key IN ('new_departments_label', 'new_departments_label_enabled')
);

DROP POLICY IF EXISTS "Visitors can read published school materials" ON storage.objects;
CREATE POLICY "Visitors can read published school materials"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'school_pdfs'
  AND (
    EXISTS (
      SELECT 1 FROM public.lecture_notes ln
      WHERE ln.file_path = objects.name
    )
    OR EXISTS (
      SELECT 1 FROM public.past_questions pq
      WHERE pq.file_path = objects.name
    )
    OR EXISTS (
      SELECT 1
      FROM public.standalone_documents doc
      JOIN public.departments d ON d.id = doc.department_id
      WHERE doc.file_path = objects.name AND d.is_visible = true
    )
    OR pdfnest_private.is_published_community_file(objects.name)
  )
);

DROP POLICY IF EXISTS "Contributors and reviewers can read their submissions" ON storage.objects;
CREATE POLICY "Contributors and reviewers can read their submissions"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'school_pdfs'
  AND name LIKE 'community/%'
  AND (
    (storage.foldername(name))[2] = (SELECT auth.uid())::text
    OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
    OR EXISTS (
      SELECT 1
      FROM public.community_uploads u
      WHERE u.file_path = objects.name
        AND (
          u.user_id = (SELECT auth.uid())
          OR (
            (SELECT public.has_role((SELECT auth.uid()), 'rep'::public.app_role))
            AND EXISTS (
              SELECT 1 FROM public.profiles p
              WHERE p.id = (SELECT auth.uid())
                AND p.department_id = u.department_id
            )
          )
        )
    )
  )
);

DROP POLICY IF EXISTS "Visitors can read library thumbnails" ON storage.objects;
CREATE POLICY "Visitors can read library thumbnails"
ON storage.objects
FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'pdf-thumbnails'
  AND (storage.foldername(name))[2] = 'standalone-documents'
  AND EXISTS (
    SELECT 1
    FROM public.standalone_documents doc
    JOIN public.departments d ON d.id = doc.department_id
    WHERE doc.thumbnail_path = objects.name AND d.is_visible = true
  )
);

DROP POLICY IF EXISTS "Avatars are public" ON storage.objects;