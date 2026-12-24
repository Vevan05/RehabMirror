-- Identities 1 and 2 already have private results from isolation.sql.
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000003');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.review_links (reviewer_id, participant_name, reviewer_name)
values ('00000000-0000-0000-0000-000000000002', 'Participant', 'Reviewer');
select set_config('test.link', (select id::text from public.review_links), false);
do $$ begin
  begin
    insert into public.assignments(link_id,target_reps) values(current_setting('test.link')::uuid,10);
    raise exception 'Participant assigned themselves';
  exception when insufficient_privilege then null; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
insert into public.assignments(link_id,target_reps) values(current_setting('test.link')::uuid,10);
select set_config('test.task', (select id::text from public.assignments), false);
do $$ begin
  if (select count(*) from public.sessions) <> 1 then raise exception 'Private result leaked'; end if;
  delete from public.review_links;
  if found then raise exception 'Reviewer could delete participant connection'; end if;
  begin
    insert into public.sessions(assignment_id,exercise_id,started_at,ended_at,active_ms,reps,interruptions)
    values (current_setting('test.task')::uuid,'bodyweight-squat',now(),now(),0,10,0);
    raise exception 'Reviewer submitted a result';
  exception when insufficient_privilege then null; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  if (select target_reps from public.assignments) is distinct from 10 then raise exception 'Missing assignment'; end if;
  for i in 1..2 loop
    insert into public.sessions(assignment_id,exercise_id,started_at,ended_at,active_ms,reps,interruptions,measurements)
    values (current_setting('test.task')::uuid,'bodyweight-squat',now()-interval '1 minute',now(),45000,8,1,
      jsonb_build_object('version',1,'shallow',1,'brief',0,'lowHipTravel',0,'unfinished',0,
        'repetitions', to_jsonb(array_fill('{"minAngle":88,"maxAngle":170,"downMs":900,"bottomMs":400,"upMs":800,"hipDropPct":24,"visibilityPct":98}'::jsonb,array[8]))))
    on conflict (participant_id,started_at,exercise_id) do nothing;
  end loop;
  begin
    insert into public.sessions(assignment_id,exercise_id,started_at,ended_at,active_ms,reps,interruptions)
    values (current_setting('test.task')::uuid,'bodyweight-squat',now(),now(),0,11,0);
    raise exception 'Second completion allowed';
  exception when unique_violation then null; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  if (select measurements->>'shallow' from public.sessions where assignment_id is not null) is distinct from '1'
    then raise exception 'Missing shared measurements'; end if;
  if (select reps from public.sessions where assignment_id is not null) is distinct from 8
    or (select count(*) from public.sessions) <> 2 then raise exception 'Reviewer result mismatch'; end if;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$ begin
  if exists(select from public.review_links) or exists(select from public.assignments)
    or exists(select from public.sessions) then raise exception 'Unrelated account read'; end if;
  begin
    insert into public.assignments(link_id,target_reps) values(current_setting('test.link')::uuid,10);
    raise exception 'Unrelated assignment allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.sessions(assignment_id,exercise_id,started_at,ended_at,active_ms,reps,interruptions)
    values (current_setting('test.task')::uuid,'bodyweight-squat',now(),now(),0,11,0);
    raise exception 'Unrelated submission allowed';
  exception when insufficient_privilege then null; end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$ begin
  begin
    insert into public.sessions(exercise_id,started_at,ended_at,active_ms,reps,interruptions,measurements)
    values ('bodyweight-squat',now(),now(),0,1,0,
      '{"version":1,"repetitions":[],"shallow":0,"brief":0,"lowHipTravel":0,"unfinished":0}');
    raise exception 'Mismatched measurement count accepted';
  exception when check_violation then null; end;
end $$;
delete from public.review_links;
do $$ begin
  if (select count(*) from public.sessions where measurements is not null) <> 1 then raise exception 'Measurements lost'; end if;
  if (select count(*) from public.sessions where assignment_id is null) <> 2 then raise exception 'Result lost'; end if;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$ begin
  if (select count(*) from public.sessions) <> 1 or exists(select from public.assignments)
    then raise exception 'Access survived disconnection'; end if;
end $$;
reset role;
