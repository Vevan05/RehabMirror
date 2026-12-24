import { fromSessionRow, type SavedSession } from "./sessions/storage";

export type Assignment = {
  id: string;
  target: number;
  createdAt: string;
  result: SavedSession | null;
};

export type ReviewLink = {
  id: string;
  role: "participant" | "reviewer";
  participant: string;
  reviewer: string;
  assignments: Assignment[];
};

export type AssignedSet = {
  id: string;
  owner: string;
  reviewer: string;
  target: number;
};

export function isId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function validName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 50;
}

type ResultRow = Parameters<typeof fromSessionRow>[0];
type LinkRow = {
  id: string;
  participant_id: string;
  reviewer_id: string;
  participant_name: string;
  reviewer_name: string;
  assignments: {
    id: string;
    target_reps: number;
    created_at: string;
    sessions: ResultRow | ResultRow[] | null;
  }[];
};

// Only display names and the role in this connection go to the dashboard.
export function toReviewLinks(rows: LinkRow[], userId: string): ReviewLink[] {
  return rows.filter(row => row.participant_id === userId || row.reviewer_id === userId).map(row => ({
    id: row.id,
    role: row.participant_id === userId ? "participant" : "reviewer",
    participant: row.participant_name,
    reviewer: row.reviewer_name,
    assignments: row.assignments.map(item => {
      const result = Array.isArray(item.sessions) ? item.sessions[0] : item.sessions;
      return {
        id: item.id, target: item.target_reps, createdAt: item.created_at,
        result: result ? fromSessionRow(result) : null,
      };
    }),
  }));
}
