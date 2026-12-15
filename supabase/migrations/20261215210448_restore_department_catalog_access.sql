-- Preserve AFIT access for existing profiles with a department assignment.
update public.profiles
set is_student = true
where department_id is not null and is_student is distinct from true;

create or replace function pdfnest_private.can_read_student_catalog()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and (p.is_student is true or p.department_id is not null)
  ) or coalesce(public.has_role((select auth.uid()), 'admin'::public.app_role), false)
    or coalesce(public.has_role((select auth.uid()), 'rep'::public.app_role), false);
$$;

revoke execute on function pdfnest_private.can_read_student_catalog() from public;
grant execute on function pdfnest_private.can_read_student_catalog() to anon, authenticated;
