-- A participant grants review access one relationship at a time.
create table public.review_links (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  participant_name text not null check (length(trim(participant_name)) between 1 and 50),
  reviewer_name text not null check (length(trim(reviewer_name)) between 1 and 50),
  created_at timestamptz not null default now(),
  check (participant_id <> reviewer_id),
  unique (participant_id, reviewer_id)
);
create index review_links_reviewer_idx on public.review_links(reviewer_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.review_links(id) on delete cascade,
  exercise_id text not null default 'bodyweight-squat' references public.exercises(id)
    check (exercise_id = 'bodyweight-squat'),
  target_reps integer not null check (target_reps between 1 and 100),
  created_at timestamptz not null default now()
);
create index assignments_link_idx on public.assignments(link_id, created_at desc);
create index assignments_exercise_idx on public.assignments(exercise_id);
create index sessions_exercise_idx on public.sessions(exercise_id);

-- Disconnecting removes access and leaves the participant's own results intact.
alter table public.sessions add column assignment_id uuid unique
  references public.assignments(id) on delete set null;

alter table public.review_links enable row level security;
alter table public.assignments enable row level security;
revoke all on public.review_links, public.assignments from public, anon, authenticated;
grant select, delete on public.review_links to authenticated;
grant insert (reviewer_id, participant_name, reviewer_name) on public.review_links to authenticated;
grant select on public.assignments to authenticated;
grant insert (link_id, target_reps) on public.assignments to authenticated;
grant insert (assignment_id) on public.sessions to authenticated;

create policy "Both sides can see the connection" on public.review_links
  for select to authenticated using ((select auth.uid()) in (participant_id, reviewer_id));
create policy "Participants connect their reviewer" on public.review_links
  for insert to authenticated with check (participant_id = (select auth.uid()));
create policy "Participants control sharing" on public.review_links
  for delete to authenticated using (participant_id = (select auth.uid()));

create policy "Both sides can see assignments" on public.assignments
  for select to authenticated using (link_id in (
    select id from public.review_links where (select auth.uid()) in (participant_id, reviewer_id)
  ));
create policy "Only connected reviewers assign" on public.assignments
  for insert to authenticated with check (link_id in (
    select id from public.review_links where reviewer_id = (select auth.uid())
  ));

alter policy "Participants can save their own sessions" on public.sessions
  with check (participant_id = (select auth.uid()) and (
    assignment_id is null or (exercise_id = 'bodyweight-squat' and assignment_id in (
      select a.id from public.assignments a join public.review_links l on l.id = a.link_id
      where l.participant_id = (select auth.uid())
    ))
  ));
alter policy "Participants can read their own sessions" on public.sessions
  using (participant_id = (select auth.uid()) or assignment_id in (
    select a.id from public.assignments a join public.review_links l on l.id = a.link_id
    where l.reviewer_id = (select auth.uid())
  ));
