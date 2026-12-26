-- Metadata only. A partial install or unrelated table must never be overwritten.
with tables as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('sessions', 'exercises')
), sharing as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('review_links', 'assignments')
), attachment as (
  select a.attrelid, a.attnum from pg_catalog.pg_attribute a join tables t on t.oid = a.attrelid
  where t.relname = 'sessions' and a.attname = 'assignment_id' and not a.attisdropped
), measurement_column as (
  select a.attrelid, a.attnum, a.atttypid from pg_catalog.pg_attribute a join tables t on t.oid = a.attrelid
  where t.relname = 'sessions' and a.attname = 'measurements' and not a.attisdropped
), workout_column as (
  select a.attrelid, a.attnum, a.atttypid from pg_catalog.pg_attribute a join tables t on t.oid = a.attrelid
  where t.relname = 'sessions' and a.attname = 'workout_started_at' and not a.attisdropped
), history as (
  select oid, relkind, reloptions from pg_catalog.pg_class where oid = to_regclass('public.session_history')
)
select
  case
    when not exists (select from workout_column) and not exists (select from history) then 'missing'
    when exists (select from workout_column w where w.atttypid = 'timestamptz'::regtype
      and has_column_privilege('authenticated', w.attrelid, w.attnum, 'INSERT')
      and exists (select from pg_catalog.pg_constraint where conrelid = w.attrelid
        and conname = 'sessions_workout_private' and convalidated))
      and exists (select from history where relkind = 'v' and 'security_invoker=true' = any(reloptions)
        and has_table_privilege('authenticated', oid, 'SELECT') and not has_table_privilege('anon', oid, 'SELECT'))
      then 'ready'
    else 'partial'
  end as workout_state,
  case
    when not exists (select from measurement_column) then 'missing'
    when exists (select from measurement_column m
      where m.atttypid = 'jsonb'::regtype
        and has_column_privilege('authenticated', m.attrelid, m.attnum, 'INSERT')
        and has_column_privilege('authenticated', m.attrelid, m.attnum, 'SELECT')
        and not has_column_privilege('anon', m.attrelid, m.attnum, 'SELECT')
        and exists (select from pg_catalog.pg_constraint where conrelid = m.attrelid
          and conname = 'sessions_measurements_v1' and convalidated))
      then 'ready'
    else 'partial'
  end as measurement_state,
  case
    when not exists (select from sharing) and not exists (select from attachment) then 'missing'
    when (select count(*) = 2 from sharing where relrowsecurity
      and has_table_privilege('authenticated', oid, 'SELECT') and not has_table_privilege('anon', oid, 'SELECT'))
      and exists (select from attachment where has_column_privilege('authenticated', attrelid, attnum, 'INSERT'))
      and (select count(*) = 5 from pg_catalog.pg_policies where schemaname = 'public'
        and tablename in ('review_links', 'assignments') and roles = array['authenticated']::name[])
      then 'ready'
    else 'partial'
  end as assignment_state,
  not exists (select from tables) as empty_schema,
  (select count(*) = 2 from tables where relkind = 'r' and relrowsecurity)
  and (select count(*) = 11 from tables t
       join pg_catalog.pg_attribute a on a.attrelid = t.oid
       where not a.attisdropped and
       ((t.relname = 'sessions' and a.attname in ('id', 'participant_id', 'exercise_id',
          'started_at', 'ended_at', 'active_ms', 'reps', 'interruptions', 'average_confidence'))
       or (t.relname = 'exercises' and a.attname in ('id','name'))))
  and (select count(*) = 3 from pg_catalog.pg_policies
       where schemaname = 'public' and roles = array['authenticated']::name[] and
       (tablename, cmd, policyname) in (
        ('exercises','SELECT','Participants can list exercises'),
        ('sessions','SELECT','Participants can read their own sessions'),
        ('sessions','INSERT','Participants can save their own sessions')))
  and (select count(*) = 2 from pg_catalog.pg_policies
       where schemaname = 'public' and tablename = 'sessions')
  and exists (select from tables t
       join pg_catalog.pg_attribute reps on reps.attrelid = t.oid and reps.attname = 'reps'
       join pg_catalog.pg_attribute owner_col on owner_col.attrelid = t.oid and owner_col.attname = 'participant_id'
       where t.relname = 'sessions'
       and has_table_privilege('authenticated', t.oid, 'SELECT')
       and has_column_privilege('authenticated', t.oid, reps.attnum, 'INSERT')
       and not has_column_privilege('authenticated', t.oid, owner_col.attnum, 'INSERT')
       and not has_table_privilege('anon', t.oid, 'SELECT'))
  as matches_migration;
