-- Phase 4 stores self-directed sets. Reviewer assignments follow separately.
create table public.exercises (
  id text primary key,
  name text not null
);
insert into public.exercises (id, name) values ('bodyweight-squat', 'Bodyweight squat');

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id text not null references public.exercises(id),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  active_ms integer not null check (active_ms >= 0),
  reps integer not null check (reps >= 0),
  interruptions integer not null check (interruptions >= 0),
  average_confidence double precision check (average_confidence between 0 and 1),
  check (isfinite(started_at) and isfinite(ended_at) and ended_at >= started_at),
  -- ISO timestamps are rounded separately from elapsed milliseconds.
  check (active_ms <= extract(epoch from (ended_at - started_at)) * 1000 + 1),
  unique (participant_id, started_at, exercise_id)
);

alter table public.exercises enable row level security;
alter table public.sessions enable row level security;
revoke all on public.sessions, public.exercises from public, anon, authenticated;
grant select on public.exercises, public.sessions to authenticated;
grant insert (exercise_id, started_at, ended_at, active_ms, reps, interruptions, average_confidence)
  on public.sessions to authenticated;

create policy "Participants can list exercises" on public.exercises
  for select to authenticated using (true);
create policy "Participants can read their own sessions" on public.sessions
  for select to authenticated using (participant_id = (select auth.uid()));
create policy "Participants can save their own sessions" on public.sessions
  for insert to authenticated with check (participant_id = (select auth.uid()));
