-- Metadata only. A partial install or unrelated table must never be overwritten.
with tables as (
  select c.oid, c.relname, c.relkind, c.relrowsecurity
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('sessions', 'exercises')
)
select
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
