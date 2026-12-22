import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

it("enforces session ownership and deduplicates retries in PostgreSQL", async () => {
  const db = new PGlite();
  try {
    for (const path of [
      "tests/database/fixture.sql",
      "supabase/migrations/202612200001_participant_sessions.sql",
      "tests/database/isolation.sql",
    ]) await db.exec(readFileSync(path, "utf8"));
    const { rows } = await db.query("select reps from public.sessions order by reps");
    expect(rows).toEqual([{ reps: 2 }, { reps: 9 }]);
  } finally {
    await db.close();
  }
}, 30000);
