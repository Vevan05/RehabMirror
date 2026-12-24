-- A summary inherits session ownership, assignment visibility and revocation.
-- Existing sessions and clients can omit measurements.
alter table public.sessions add column measurements jsonb,
  add constraint sessions_measurements_v1 check (
    measurements is null or (
      jsonb_typeof(measurements) = 'object'
      and octet_length(measurements::text) <= 131072
      and measurements @> '{"version":1}'::jsonb
      and measurements ?& array['repetitions','shallow','lowHipTravel','brief','unfinished']
      and (measurements - array['version','repetitions','shallow','lowHipTravel','brief','unfinished']) = '{}'::jsonb
      and jsonb_typeof(measurements->'repetitions') = 'array'
      and jsonb_array_length(measurements->'repetitions') = reps and reps <= 500
    )
  );
grant insert (measurements) on public.sessions to authenticated;
