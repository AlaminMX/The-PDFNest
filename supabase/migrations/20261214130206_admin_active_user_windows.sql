-- A distinct account is active when it has a successful event or session start.
create or replace function public.admin_active_user_windows(
  p_department uuid default null,
  p_level integer default null
)
returns table (daily bigint, weekly bigint, monthly bigint, report_day date, as_of timestamptz)
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'Africa/Lagos'
as $$
declare
  today date := current_date;
  cutoff timestamptz := statement_timestamp();
  month_start timestamptz := (today - 29)::timestamptz;
begin
  if not coalesce(public.has_role((select auth.uid()), 'admin'::public.app_role), false) then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;

  return query
    with activity as (
      select e.user_id, e.happened_at from pdfnest_reporting.analytics_activity e
      where e.happened_at between month_start and cutoff
        and upper(e.action) not in ('SESSION_END', 'LOGOUT', 'LOGIN_FAILED')
      union all
      select l.user_id::text, l.created_at from public.user_activity_logs l
      where l.created_at between month_start and cutoff
        and coalesce(upper(l.details->>'status'), 'OK') in ('OK', 'SUCCESS')
        and upper(l.activity_type) not in ('SESSION_END', 'LOGOUT', 'LOGIN_FAILED')
      union all
      select s.user_id::text, s.login_at from public.user_sessions s
      where s.login_at between month_start and cutoff
    ), latest as (
      select u.id, max(a.happened_at) as last_seen
      from activity a
      join auth.users u on u.id::text = a.user_id and u.created_at <= a.happened_at
      left join public.profiles p on p.id = u.id
      where (p_department is null or p.department_id = p_department)
        and (p_level is null or p.level = p_level)
      group by u.id
    )
    select count(*) filter (where last_seen >= today::timestamptz),
      count(*) filter (where last_seen >= (today - 6)::timestamptz),
      count(*), today, cutoff
    from latest;
end;
$$;

revoke execute on function public.admin_active_user_windows(uuid, integer) from public, anon;
grant execute on function public.admin_active_user_windows(uuid, integer) to authenticated;
