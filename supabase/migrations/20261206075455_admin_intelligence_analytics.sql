-- Production installations can have the structured stream, the legacy log, or neither.
create schema if not exists pdfnest_reporting;
revoke all on schema pdfnest_reporting from public, anon, authenticated;

do $migration$
begin
  if to_regclass('public.activity_events') is not null then
    create index if not exists idx_activity_events_analytics_user_time
      on public.activity_events (user_id, timestamp) where status in ('OK','SUCCESS');
    execute $view$
      create or replace view pdfnest_reporting.analytics_activity as
      select e.user_id::text as user_id, e.timestamp as happened_at, e.action::text as action,
        e.context as context
      from public.activity_events e
      where e.status in ('OK','SUCCESS')
    $view$;
  elsif to_regclass('public.user_activity_logs') is not null then
    execute $view$
      create or replace view pdfnest_reporting.analytics_activity as
      select e.user_id::text as user_id, e.created_at as happened_at,
        upper(e.activity_type)::text as action,
        coalesce(e.details->'context', e.details, '{}'::jsonb) as context
      from public.user_activity_logs e
      where e.created_at is not null
        and coalesce(upper(e.details->>'status'), 'OK') in ('OK','SUCCESS')
    $view$;
  else
    execute $view$
      create or replace view pdfnest_reporting.analytics_activity as
      select null::text as user_id, null::timestamptz as happened_at,
        null::text as action, null::jsonb as context
      where false
    $view$;
  end if;
end;
$migration$;

revoke all on pdfnest_reporting.analytics_activity from public, anon, authenticated;

create or replace function public.admin_intelligence_analytics(
  p_start date,
  p_end date,
  p_department uuid default null,
  p_level integer default null,
  p_grain text default 'day'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'Africa/Lagos'
as $$
declare
  today date := current_date;
  start_at timestamptz := p_start::timestamptz;
  end_at timestamptz := (p_end + 1)::timestamptz;
  previous_at timestamptz := (p_start - (p_end - p_start + 1))::timestamptz;
begin
  if not coalesce(public.has_role((select auth.uid()), 'admin'::public.app_role), false) then
    raise exception 'Administrator role required' using errcode = '42501';
  end if;
  if p_start is null or p_end is null or p_start > p_end or p_end > today
     or p_end - p_start >= 366 or p_grain is null or p_grain not in ('day','week','month') then
    raise exception 'Choose a valid reporting range of up to 366 days' using errcode = '22023';
  end if;

  return (
    with accounts as materialized (
      select u.id, u.created_at, p.department_id, p.level,
        coalesce(d.name, 'Unassigned') as department,
        coalesce(f.name, 'Unassigned') as faculty
      from auth.users u
      left join public.profiles p on p.id = u.id
      left join public.departments d on d.id = p.department_id
      left join public.faculties f on f.id = coalesce(d.faculty_id, p.faculty_id)
      where u.created_at is not null
        and (p_department is null or p.department_id = p_department)
        and (p_level is null or p.level = p_level)
    ),
    action_names(raw, feature) as (
      values ('PAGE_VIEW','Page views'), ('LOGIN','Logins'), ('LOGIN_SUCCESS','Logins'),
        ('FILE_UPLOAD','Personal uploads'), ('UPLOAD_PDF','Personal uploads'),
        ('DOCUMENT_PUBLISHED','Published uploads'), ('LECTURE_NOTE_UPLOAD','Published uploads'),
        ('CONTRIBUTE_UPLOAD','Contributions'), ('DOCUMENT_COPIED','Document copies'),
        ('FILE_DOWNLOAD','Downloads'), ('DOWNLOAD_PDF','Downloads'),
        ('PDF_VIEW','Document views'), ('VIEW_PDF','Document views'),
        ('PDF_OPEN','Document opens'), ('OPEN_PDF','Document opens'),
        ('LECTURE_NOTE_VIEW','Document views'),
        ('AI_SUMMARY','AI summaries'), ('AI_SUMMARY_GENERATE','AI summaries'),
        ('AI_STUDY_GUIDE','AI study guides'), ('AI_STUDY_GUIDE_GENERATE','AI study guides'),
        ('AI_VOICE','AI voice'), ('AI_VOICE_GENERATE','AI voice'),
        ('AI_TRANSLATE','AI translation'), ('AI_TRANSLATE_GENERATE','AI translation'),
        ('AI_CHAT','AI chat'), ('AI_CHAT_ASK','AI chat'),
        ('PROFILE_UPDATE','Profile updates'), ('AVATAR_UPDATE','Profile updates'),
        ('CATEGORY_CREATE','Category changes'), ('CATEGORY_DELETE','Category changes'),
        ('FILE_DELETE','Document management'), ('DELETE_PDF','Document management'),
        ('FILE_RENAME','Document management'), ('RENAME_PDF','Document management'),
        ('UPLOAD_APPROVED','Moderation'), ('UPLOAD_REJECTED','Moderation')
    ),
    coverage as (
      select (
        select e.happened_at::date from pdfnest_reporting.analytics_activity e
        join action_names n on n.raw = e.action
        where e.user_id <> 'guest'
        order by e.happened_at limit 1
      ) as first_day
    ),
    events as materialized (
      select a.id as user_id, e.happened_at, e.happened_at::date as day, n.feature,
        case when n.feature = 'Downloads' and e.happened_at >= start_at and e.happened_at < end_at
          then coalesce(e.context #>> '{details,fileId}', e.context ->> 'fileId') end as file_ref
      from accounts a
      join pdfnest_reporting.analytics_activity e on e.user_id = a.id::text and e.happened_at >= a.created_at
      join action_names n on n.raw = e.action
      where e.happened_at < greatest(end_at,(today+1)::timestamptz)
    ),
    activity_days as materialized (select distinct user_id, day from events),
    uploads as materialized (
      select p.user_id, p.created_at, p.file_size, 'Personal library' as kind, 'pdfs' as bucket,
        p.storage_path as path, null::uuid as department_id, null::integer as level,
        null::text as course, null::text as file_ref, null::text as title
      from public.pdf_files p
      union all
      select n.uploaded_by, n.created_at, n.file_size, 'Lecture notes', 'school_pdfs',
        n.file_path, c.department_id, coalesce(n.level,c.level), c.code, n.id::text, n.title
      from public.lecture_notes n join public.courses c on c.id = n.course_id
      union all
      select q.uploaded_by, q.created_at, q.file_size, 'Past questions', 'school_pdfs',
        q.file_path, null, coalesce(q.level,c.level), c.code, q.id::text, q.title
      from public.past_questions q join public.pq_courses c on c.id = q.pq_course_id
      union all
      select d.uploaded_by, d.created_at, d.file_size, 'Department documents', 'school_pdfs',
        d.file_path, d.department_id, null, null, d.id::text, d.title
      from public.standalone_documents d
      union all
      select p.user_id, p.created_at, p.file_size, 'Final year projects', 'project-files',
        p.file_path, p.department_id, null, null, p.id::text, p.title
      from public.final_year_projects p where p.status = 'approved'
    ),
    documents as materialized (
      select u.*, coalesce(d.name, 'Unassigned') as department,
        case when lower(u.path) ~ '\.[a-z0-9]{1,8}$'
          then upper(substring(lower(u.path) from '\.([a-z0-9]{1,8})$'))
          else 'Unknown' end as format
      from uploads u left join public.departments d on d.id = u.department_id
      where (p_department is null or u.department_id = p_department)
        and (p_level is null or u.level = p_level)
    ),
    stored_objects as (
      select bucket, path, max(file_size) as bytes
      from documents group by bucket, path
    ),
    uploads_by_user as (
      select user_id, max(created_at) as last_upload from (
        select user_id, created_at from uploads
        union all select user_id, created_at from public.community_uploads
        union all select user_id, created_at from public.final_year_projects where status is distinct from 'approved'
        union all select user_id, happened_at from events where feature in ('Personal uploads','Published uploads','Contributions')
      ) u where created_at < end_at group by user_id
    ),
    user_activity as (
      select user_id,
        count(*) filter (where happened_at >= start_at) as period_events,
        count(distinct day) filter (where happened_at >= start_at) as period_days,
        min(happened_at) as first_event,
        max(happened_at) as last_event
      from events where happened_at < end_at group by user_id
    ),
    segments as (
      select a.id, a.created_at, a.department, a.level, coalesce(v.period_events, 0) as period_events,
        coalesce(v.period_days, 0) as period_days, v.first_event, v.last_event, u.last_upload
      from accounts a left join user_activity v on v.user_id = a.id
      left join uploads_by_user u on u.user_id = a.id
      where a.created_at < end_at
    ),
    user_summary as (
      select count(*) filter(where created_at >= start_at) as new_users,
        count(*) filter(where created_at >= previous_at and created_at < start_at) as previous_users,
        count(*) filter(where period_events > 0) as active,
        count(*) filter(where period_events = 0) as inactive,
        count(*) filter(where period_days >= 3) as highly_engaged,
        count(*) filter(where period_events > 0 and created_at < start_at) as returning,
        count(*) filter(where period_events > 0 and created_at >= start_at) as new_active,
        count(*) filter(where period_days = 1) as one_day_active,
        count(*) filter(where period_days > 1) as multiple_days_active,
        count(*) filter(where first_event is null) as never_active,
        count(*) filter(where last_upload is null) as never_uploaded,
        count(*) filter(where last_upload is not null and (last_event is null or last_event <= last_upload)) as no_activity_after_upload,
        coalesce(sum(period_events),0) as activities
      from segments
    ),
    timeline as (
      select date_trunc(p_grain, t)::date as day
      from generate_series(p_start::timestamp, p_end::timestamp, interval '1 day') t
      group by 1
    ),
    growth as (
      select date_trunc(p_grain, created_at)::date as day, count(*) as registrations
      from accounts where created_at >= start_at and created_at < end_at group by 1
    ),
    engagement as (
      select date_trunc(p_grain, happened_at)::date as day, count(*) as events,
        count(distinct user_id) as active
      from events where happened_at >= start_at and happened_at < end_at group by 1
    ),
    document_growth as (
      select date_trunc(p_grain, created_at)::date as day, count(*) as uploads,
        coalesce(sum(file_size),0) as bytes
      from documents where created_at >= start_at and created_at < end_at group by 1
    ),
    retention_windows(label, offset_days, end_offset) as (
      values ('Day 1',1,2), ('Day 7',7,8), ('Day 30',30,31), ('Week 2',7,14), ('Month 2',30,60)
    ),
    cohort_members as (
      select a.id, date_trunc('month',a.created_at)::date as cohort, a.created_at::date as signup_day
      from accounts a where a.created_at >= start_at and a.created_at < end_at
    ),
    cohort_activity as (
      select d.user_id, array_agg(d.day) as days
      from activity_days d join cohort_members c on c.id = d.user_id
      where d.day >= c.signup_day + 1 and d.day < c.signup_day + 60
        and d.day < least(today,p_end + 1)
      group by d.user_id
    ),
    cohort_rates as (
      select c.cohort, w.label, count(*) as cohort_size,
        count(*) filter (where eligible) as eligible,
        count(*) filter (where eligible and exists (
          select 1 from unnest(a.days) as x(day)
          where x.day >= c.signup_day + w.offset_days and x.day < c.signup_day + w.end_offset
        )) as retained
      from cohort_members c left join cohort_activity a on a.user_id = c.id
      cross join retention_windows w cross join coverage v
      cross join lateral (select c.signup_day + w.offset_days >= v.first_day
        and c.signup_day + w.end_offset <= least(today,p_end + 1) as eligible) e
      group by c.cohort, w.label
    ),
    document_downloads as (
      select d.title, d.course, d.kind, count(*) as downloads
      from events e join documents d on d.file_ref = e.file_ref
      where e.happened_at >= start_at and e.happened_at < end_at
      group by d.file_ref,d.title,d.course,d.kind order by downloads desc, d.title limit 25
    )
    select jsonb_build_object(
      'period',jsonb_build_object('start',p_start,'end',p_end,'previous_start',previous_at::date,'previous_end',p_start-1,'timezone','Africa/Lagos'),
      'coverage_start',(select first_day from coverage),
      'users', (
        select jsonb_build_object(
          'registered',count(*),
          'today',count(*) filter(where created_at >= today::timestamptz),
          'week',count(*) filter(where created_at >= date_trunc('week',today::timestamp)::timestamptz),
          'month',count(*) filter(where created_at >= date_trunc('month',today::timestamp)::timestamptz)
        ) from accounts
      ),
      'active_windows', (
        select jsonb_build_object(
          'daily',count(distinct user_id) filter(where day = today),
          'weekly',count(distinct user_id) filter(where day >= today-6),
          'monthly',count(distinct user_id) filter(where day >= today-29)
        ) from activity_days where day between today-29 and today
      ),
      'segments',(select to_jsonb(s) from user_summary s),
      'segment_departments',coalesce((
        select jsonb_agg(to_jsonb(x) order by segment, users desc, department) from (
          select s.department, g.segment, count(*) as users
          from segments s cross join lateral (values
            ('New',s.created_at >= start_at), ('Active',s.period_days > 0),
            ('Highly engaged',s.period_days >= 3), ('Inactive',s.period_days = 0),
            ('Returning',s.period_days > 0 and s.created_at < start_at),
            ('Never active',s.first_event is null), ('No recorded upload',s.last_upload is null),
            ('No activity after last upload',s.last_upload is not null and (s.last_event is null or s.last_event <= s.last_upload))
          ) g(segment, included) where g.included group by 1,2
        ) x
      ),'[]'::jsonb),
      'available_levels',(select coalesce(jsonb_agg(distinct level order by level),'[]'::jsonb) from public.profiles where level is not null),
      'series',coalesce((
        select jsonb_agg(to_jsonb(x) order by day) from (
          select t.day, coalesce(g.registrations,0) as registrations,
            (select count(*) from accounts where created_at < start_at) +
              sum(coalesce(g.registrations,0)) over (order by t.day) as cumulative,
            case when exists (select 1 from coverage where first_day < t.day + ('1 ' || p_grain)::interval)
              then coalesce(e.events,0) end as events,
            case when exists (select 1 from coverage where first_day < t.day + ('1 ' || p_grain)::interval)
              then coalesce(e.active,0) end as active,
            coalesce(d.uploads,0) as uploads, coalesce(d.bytes,0) as bytes
          from timeline t left join growth g using(day) left join engagement e using(day)
          left join document_growth d using(day)
        ) x
      ),'[]'::jsonb),
      'departments', coalesce((
        select jsonb_agg(to_jsonb(x) order by users desc, name) from (
          select coalesce(d.name,'Unassigned') as name, count(a.id) as users,
            count(a.id) filter(where a.created_at >= start_at and a.created_at < end_at) as new_users,
            count(a.id) filter(where a.created_at >= previous_at and a.created_at < start_at) as previous_users
          from public.departments d full join accounts a on a.department_id = d.id
          where (p_department is null or d.id = p_department)
          group by d.id, d.name
        ) x
      ),'[]'::jsonb),
      'faculties', coalesce((
        select jsonb_agg(to_jsonb(x) order by users desc, name) from
          (select faculty as name, count(*) as users from accounts group by 1) x
      ),'[]'::jsonb),
      'levels', coalesce((
        select jsonb_agg(to_jsonb(x) order by users desc, name) from
          (select coalesce(level::text,'Unassigned') as name, count(*) as users from accounts group by 1) x
      ),'[]'::jsonb),
      'features',coalesce((
        select jsonb_agg(to_jsonb(x) order by events desc, name) from (
          select feature as name, count(*) as events, count(distinct user_id) as users
          from events where happened_at >= start_at and happened_at < end_at group by 1
        ) x
      ),'[]'::jsonb),
      'most_active',coalesce((
        select jsonb_agg(to_jsonb(x) order by events desc, account) from (
          select left(md5(id::text),12) as account, department, level, period_events as events, period_days as days
          from segments where period_events > 0 order by events desc, id limit 25
        ) x
      ),'[]'::jsonb),
      'retention',coalesce((select jsonb_agg(to_jsonb(x) order by cohort, label) from cohort_rates x),'[]'::jsonb),
      'documents',(select jsonb_build_object(
        'retained',count(*), 'period_uploads',count(*) filter(where created_at >= start_at and created_at < end_at),
        'bytes',(select coalesce(sum(bytes),0) from stored_objects),
        'average_size',avg(file_size) filter(where created_at >= start_at and created_at < end_at),
         'downloads',(select count(*) from events where feature = 'Downloads' and happened_at >= start_at and happened_at < end_at),
        'all_downloads',(select count(*) from events where feature = 'Downloads')
      ) from documents),
      'document_groups', coalesce((
        select jsonb_agg(to_jsonb(x) order by category, uploads desc, name) from (
          select g.category, g.name, count(*) as uploads, coalesce(sum(d.file_size),0) as bytes
          from documents d cross join lateral (values
            ('Department',d.department), ('Course',case when d.course is not null then d.course || ' · ' || d.department end),
            ('Type',d.kind), ('Format',d.format)
          ) g(category,name)
          where d.created_at >= start_at and d.created_at < end_at and g.name is not null group by 1,2
        ) x
      ),'[]'::jsonb),
      'document_downloads',coalesce((select jsonb_agg(to_jsonb(x) order by downloads desc,title) from document_downloads x),'[]'::jsonb)
    )
  );
end;
$$;

-- Only the aggregate function is exposed. The underlying table grants remain intact.
revoke all on function public.admin_intelligence_analytics(date,date,uuid,integer,text) from public, anon, authenticated;
grant execute on function public.admin_intelligence_analytics(date,date,uuid,integer,text) to authenticated;
