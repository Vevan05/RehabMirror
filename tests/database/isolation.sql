-- Run with fixture.sql and the Phase 4 migration in a disposable cluster.
set role authenticated;
do $$ begin if not row_security_active('public.sessions') then raise exception 'Row security is inactive'; end if; end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
insert into public.sessions (exercise_id, started_at, ended_at, active_ms, reps, interruptions, average_confidence)
  values ('bodyweight-squat', '2026-12-20 10:00Z', '2026-12-20 10:01Z', 55000, 9, 1, 0.93)
  on conflict (participant_id, started_at, exercise_id) do nothing;
insert into public.sessions (exercise_id, started_at, ended_at, active_ms, reps, interruptions, average_confidence)
  values ('bodyweight-squat', '2026-12-20 10:00Z', '2026-12-20 10:01Z', 55000, 9, 1, 0.93)
  on conflict (participant_id, started_at, exercise_id) do nothing;
do $$
begin
  if (select count(*) from public.sessions) <> 1 or (select reps from public.sessions) <> 9 then
    raise exception 'Owner could not reopen the set or retry created a duplicate';
  end if;
  begin
    insert into public.sessions (exercise_id, started_at, ended_at, active_ms, reps, interruptions)
      values ('bodyweight-squat', now(), now(), 60000, 2, 0);
    raise exception 'Invalid duration was accepted';
  exception when check_violation then null;
  end;
  begin
    update public.sessions set reps = 200;
    raise exception 'Update unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists (select from public.sessions) then raise exception 'Cross-account read'; end if;
  begin
    insert into public.sessions (participant_id, exercise_id, started_at, ended_at, active_ms, reps, interruptions)
      values ('00000000-0000-0000-0000-000000000001', 'bodyweight-squat', now(), now(), 0, 0, 0);
    raise exception 'Cross-account insert unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
  insert into public.sessions (exercise_id, started_at, ended_at, active_ms, reps, interruptions)
    values ('bodyweight-squat', '2026-12-20 10:00Z', '2026-12-20 10:01Z', 22000, 2, 0);
  if (select count(*) from public.sessions) <> 1 or (select reps from public.sessions) <> 2 then
    raise exception 'Second participant history incorrect';
  end if;
end $$;
set role anon;
do $$
begin
  begin
    perform * from public.sessions;
    raise exception 'Guest read unexpectedly allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.sessions) <> 2 then raise exception 'Unexpected total'; end if;
end $$;
select 'session isolation checks passed';
