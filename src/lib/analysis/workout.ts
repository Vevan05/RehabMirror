import type { SessionResult } from "../sessions/result";
import type { WorkoutPlan } from "../sessions/workout";
import { scoreSet } from "./score";

export function compareSets(sets: readonly SessionResult[]) {
  const rows = sets.map(set => {
    const data = set.measurements;
    return {
      set,
      score: data ? scoreSet(data)?.score ?? null : null,
      misses: data ? data.shallow + data.lowHipTravel + data.brief : null,
    };
  });
  const activeMs = sets.reduce((sum, set) => sum + set.activeMs, 0);
  const reps = sets.reduce((sum, set) => sum + set.reps, 0);
  const notes: string[] = [];
  const first = sets[0]?.averageRepMs;
  const last = sets.at(-1)?.averageRepMs;
  if (sets.length > 1 && first && last) {
    const delta = Math.round((last / first - 1) * 100);
    notes.push(delta === 0 ? "Your average time per rep stayed steady from the first set to the last." :
      `Your average time per rep was ${Math.abs(delta)}% ${delta > 0 ? "longer" : "shorter"} in set ${sets.length} than in set 1.`);
  }
  const scores = rows.flatMap(row => row.score === null ? [] : [row.score]);
  const best = Math.max(...scores);
  if (scores.length >= 2 && scores.filter(score => score === best).length === 1) {
    notes.push(`Set ${rows.findIndex(row => row.score === best) + 1} was your most consistent at ${best}/100.`);
  }
  const missed = rows.at(-1)?.misses;
  if (missed) notes.push(`The tracker detected ${missed} missed ${missed === 1 ? "attempt" : "attempts"} in your last set.`);
  return { rows, activeMs, reps, notes };
}

export function reviewWorkout(sets: readonly SessionResult[], plan: WorkoutPlan) {
  return { ...compareSets(sets), completed: sets.filter(set => set.reps >= plan.reps).length };
}
