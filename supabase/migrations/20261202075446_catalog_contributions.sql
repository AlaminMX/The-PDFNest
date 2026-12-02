create table public.catalog_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null default auth.uid(),
  department_id uuid references public.departments(id) on delete cascade,
  faculty_id uuid references public.faculties(id) on delete cascade,
  department_name text,
  level integer not null check (level in (100, 200, 300, 400, 500)),
  semester text not null check (semester in ('first', 'second')),
  courses jsonb not null check (jsonb_typeof(courses) = 'array' and jsonb_array_length(courses) <= 100 and octet_length(courses::text) <= 40000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  check (
    (department_id is not null and faculty_id is null and department_name is null and jsonb_array_length(courses) > 0)
    or (department_id is null and faculty_id is not null and department_name is not null
      and length(btrim(department_name)) between 1 and 120 and department_name ~ '[a-zA-Z0-9]')
  )
);

alter table public.catalog_contributions enable row level security;
revoke all on public.catalog_contributions from public, anon, authenticated;
grant insert (department_id, faculty_id, department_name, level, semester, courses)
  on public.catalog_contributions to authenticated;

create policy "Users submit pending catalog contributions"
  on public.catalog_contributions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');

create index catalog_contributions_pending_created_at
  on public.catalog_contributions (created_at) where status = 'pending';

create function public.pending_catalog_contributions()
returns table (
  id uuid, department_id uuid, faculty_id uuid, department_name text,
  level integer, semester text, courses jsonb, created_at timestamptz,
  submitter_name text, submitter_department text
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.department_id, r.faculty_id, r.department_name, r.level, r.semester,
    r.courses, r.created_at, coalesce(nullif(p.display_name, ''), nullif(p.nickname, ''), r.user_id::text),
    d.name
  from public.catalog_contributions r
  left join public.profiles p on p.id = r.user_id
  left join public.departments d on d.id = p.department_id
  where r.status = 'pending'
    and public.has_role((select auth.uid()), 'admin'::public.app_role)
  order by r.created_at desc;
$$;

create function public.review_catalog_contribution(request_id uuid, approve boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  request public.catalog_contributions%rowtype;
  target_department uuid;
  department_slug text;
  reviewer uuid := auth.uid();
begin
  if reviewer is null or not coalesce(public.has_role(reviewer, 'admin'::public.app_role), false) then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;

  select * into request from public.catalog_contributions
    where id = request_id and status = 'pending' for update;
  if not found then
    raise exception 'This contribution has already been reviewed or is unavailable';
  end if;

  if approve then
    if exists (
      select 1 from jsonb_array_elements(request.courses) as course(item)
      where jsonb_typeof(item) <> 'object'
        or coalesce(item->>'code', '') !~ '^[A-Za-z0-9][A-Za-z0-9 -]{1,29}$'
        or length(btrim(coalesce(item->>'name', ''))) not between 1 and 200
        or coalesce(item->>'credit_units', '') !~ '^([1-9]|10)$'
    ) then
      raise exception 'This contribution contains invalid course details';
    end if;
    if exists (
      select 1 from jsonb_array_elements(request.courses) as course(item)
      group by regexp_replace(regexp_replace(upper(item->>'code'), '[^A-Z0-9]', '', 'g'), '^AFIT', '')
      having count(*) > 1
    ) then
      raise exception 'This contribution contains duplicate course codes';
    end if;

    target_department := request.department_id;
    if target_department is null then
      department_slug := trim(both '-' from regexp_replace(lower(btrim(request.department_name)), '[^a-z0-9]+', '-', 'g'));
      perform 1 from public.faculties where id = request.faculty_id for update;
      select id into target_department from public.departments
        where slug = department_slug and faculty_id = request.faculty_id;
      if target_department is null then
        insert into public.departments (name, slug, faculty_id, display_order, is_visible)
        values (btrim(request.department_name), department_slug, request.faculty_id,
          (select coalesce(max(display_order), 0) + 1 from public.departments), true)
        returning id into target_department;
      end if;
    end if;

    perform 1 from public.departments where id = target_department for update;
    insert into public.courses (department_id, code, name, level, semester, credit_units, status, suggested_by)
    select target_department, upper(item->>'code'), btrim(item->>'name'), request.level,
      request.semester, (item->>'credit_units')::integer, 'approved', request.user_id
    from jsonb_array_elements(request.courses) as course(item)
    where not exists (
      select 1 from public.courses existing
      where existing.department_id = target_department
        and existing.level = request.level and existing.semester = request.semester
        and regexp_replace(regexp_replace(upper(existing.code), '[^A-Z0-9]', '', 'g'), '^AFIT', '') =
            regexp_replace(regexp_replace(upper(item->>'code'), '[^A-Z0-9]', '', 'g'), '^AFIT', '')
    );
  end if;

  update public.catalog_contributions
    set status = case when approve then 'approved' else 'rejected' end,
        reviewed_by = reviewer, reviewed_at = now()
    where id = request_id;
end;
$$;

revoke execute on function public.pending_catalog_contributions() from public, anon;
revoke execute on function public.review_catalog_contribution(uuid, boolean) from public, anon;
grant execute on function public.pending_catalog_contributions() to authenticated;
grant execute on function public.review_catalog_contribution(uuid, boolean) to authenticated;
