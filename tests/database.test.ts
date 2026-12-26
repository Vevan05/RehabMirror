import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

it("enforces session ownership and deduplicates retries in PostgreSQL", async () => {
  const db = new PGlite();
  try {
    for (const path of [
      "tests/database/fixture.sql",
      "supabase/migrations/20261222102044_participant_sessions.sql",
      "tests/database/isolation.sql",
    ]) await db.exec(readFileSync(path, "utf8"));
    const { rows } = await db.query("select reps from public.sessions order by reps");
    expect(rows).toEqual([{ reps: 2 }, { reps: 9 }]);
    await db.exec(readFileSync("supabase/migrations/20261224100949_reviewer_assignments.sql", "utf8"));
    await db.exec(readFileSync("supabase/migrations/20261224113648_session_measurements.sql", "utf8"));
    await db.exec(readFileSync("tests/database/assignments.sql", "utf8"));
    const saved = await db.query("select reps from public.sessions order by reps");
    expect(saved.rows).toEqual([{ reps: 2 }, { reps: 8 }, { reps: 9 }]);
  } finally {
    await db.close();
  }
}, 30000);

it("groups only workout saves before paging and preserves private access", async () => {
  const db = new PGlite();
  try {
    for (const file of [
      "tests/database/fixture.sql",
      "supabase/migrations/20261222102044_participant_sessions.sql",
      "supabase/migrations/20261224100949_reviewer_assignments.sql",
      "supabase/migrations/20261224113648_session_measurements.sql",
    ]) await db.exec(readFileSync(file, "utf8"));
    const owner = "set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';";
    await db.exec(owner);
    const insert = `insert into public.sessions
      (exercise_id, started_at, ended_at, active_ms, reps, interruptions, measurements)
      select 'bodyweight-squat', t, t + interval '10 seconds', 10000, 3, 0,
        '{"version":1,"repetitions":[{},{},{}],"shallow":0,"brief":0,"lowHipTravel":0,"unfinished":0}'::jsonb
      from generate_series($1::timestamptz, $2::timestamptz, interval '1 minute') as times(t)`;
    await db.query(insert, ["2026-12-25 12:00Z", "2026-12-25 12:02Z"]);
    for (const time of ["2026-12-25 12:03Z", "2026-12-25 12:04Z"]) await db.query(insert, [time, time]);
    await db.exec("reset role");
    await db.exec(readFileSync("supabase/migrations/20261226103307_workout_history.sql", "utf8"));
    await db.exec(owner);
    const history = "select planned, jsonb_array_length(sets) as size from session_history order by started_at desc";
    expect((await db.query(history)).rows).toEqual([
      { planned: false, size: 1 }, { planned: false, size: 1 }, { planned: true, size: 3 },
    ]);
    await db.exec(`insert into public.sessions
      (exercise_id, started_at, ended_at, active_ms, reps, interruptions, workout_started_at)
      values ('bodyweight-squat','2026-12-26 12:01Z','2026-12-26 12:02Z',3000,2,0,'2026-12-26 12:00Z'),
             ('bodyweight-squat','2026-12-26 12:00Z','2026-12-26 12:01Z',4000,4,0,'2026-12-26 12:00Z'),
             ('bodyweight-squat','2026-12-26 12:03Z','2026-12-26 12:04Z',2000,1,0,'2026-12-26 12:03Z')`);
    expect((await db.query(history + " limit 2")).rows).toEqual([{ planned: true, size: 1 }, { planned: true, size: 2 }]);
    expect((await db.query("select sets->0->>'reps' as first from session_history order by started_at desc limit 1 offset 1")).rows)
      .toEqual([{ first: "4" }]);
    await db.exec("set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002'");
    expect((await db.query(history)).rows).toHaveLength(0);
    await db.exec("set role anon");
    await expect(db.query(history)).rejects.toThrow(/permission denied/);
  } finally {
    await db.close();
  }
}, 30000);
