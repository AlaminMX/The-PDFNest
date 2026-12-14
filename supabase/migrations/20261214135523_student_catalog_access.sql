-- Keep public faculty/department discovery while protecting AFIT documents.
create or replace function pdfnest_private.can_read_student_catalog()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_student is true
  ) or coalesce(public.has_role((select auth.uid()), 'admin'::public.app_role), false)
    or coalesce(public.has_role((select auth.uid()), 'rep'::public.app_role), false);
$$;

revoke execute on function pdfnest_private.can_read_student_catalog() from public;
grant execute on function pdfnest_private.can_read_student_catalog() to anon, authenticated;

create policy "Student catalog access" on public.lecture_notes
  as restrictive for select to anon, authenticated using ((select pdfnest_private.can_read_student_catalog()));
create policy "Student catalog access" on public.past_questions
  as restrictive for select to anon, authenticated using ((select pdfnest_private.can_read_student_catalog()));
create policy "Student catalog access" on public.standalone_documents
  as restrictive for select to anon, authenticated using ((select pdfnest_private.can_read_student_catalog()));

-- Restrictive policy also covers overlapping legacy read policies. Preserve
-- tile backgrounds and the owner's access to their pending community uploads.
create policy "Student school PDF access" on storage.objects
  as restrictive for select to anon, authenticated using (
    bucket_id <> 'school_pdfs'
    or name like 'tile-assets/%'
    or (select pdfnest_private.can_read_student_catalog())
    or (name like 'community/%' and (storage.foldername(name))[2] = (select auth.uid())::text
      and not pdfnest_private.is_published_community_file(name))
  );
