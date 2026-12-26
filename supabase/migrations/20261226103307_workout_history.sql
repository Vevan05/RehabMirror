-- A personal workout is identified by owner, exercise and its first set's
-- start time. Ordinary sessions and assignments leave the marker null.
alter table public.sessions add column workout_started_at timestamptz,
  add constraint sessions_workout_private check (
    workout_started_at is null or
    (assignment_id is null and isfinite(workout_started_at) and workout_started_at <= started_at)
  );
grant insert (workout_started_at) on public.sessions to authenticated;

-- The previous API inserted a whole workout in one transaction. Recover only
-- recent private batches matching its shape. Never infer a group from proximity.
with candidates as (
  select id, participant_id, exercise_id, started_at, reps, measurements is not null as measured,
    assignment_id, xmin::text as batch,
    lag(ended_at) over (partition by participant_id, exercise_id, xmin::text order by started_at) as prior_end
  from public.sessions
  where age(xmin) between 0 and 100000000 and xmin::text not in ('0','1','2')
), batches as (
  select participant_id, exercise_id, batch, min(started_at) as first_start
  from candidates
  group by participant_id, exercise_id, batch
  having count(*) between 2 and 10
    and bool_and(measured and assignment_id is null and reps <= 100
      and (prior_end is null or prior_end <= started_at))
)
update public.sessions s set workout_started_at = b.first_start
from candidates c join batches b using (participant_id, exercise_id, batch)
where c.id = s.id;

-- Paginate whole history entries. Use the caller's permissions and explicitly
-- exclude other people's shared assignments from personal history.
create view public.session_history with (security_invoker = true) as
select participant_id, exercise_id, min(started_at) as started_at,
  workout_started_at is not null as planned,
  jsonb_agg(jsonb_build_object(
    'id', id, 'exercise_id', exercise_id, 'started_at', started_at, 'ended_at', ended_at,
    'active_ms', active_ms, 'reps', reps, 'interruptions', interruptions,
    'average_confidence', average_confidence, 'measurements', measurements
  ) order by started_at) as sets
from public.sessions
where participant_id = (select auth.uid())
group by participant_id, exercise_id, workout_started_at, coalesce(workout_started_at, started_at);
revoke all on public.session_history from public, anon, authenticated;
grant select on public.session_history to authenticated;
