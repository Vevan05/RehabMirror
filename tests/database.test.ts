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
