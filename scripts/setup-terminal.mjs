import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { setupProject } from "./supabase-setup.mjs";

export async function configure(ref) {
  if (!process.stdin.isTTY) throw new Error("Run npm run supabase:setup in an interactive terminal.");
  console.log("Target Supabase project", ref);
  console.log("Create a temporary project-scoped token at https://supabase.com/dashboard/account/tokens");
  console.log("Grant Database read only, plus Migrations, Auth config and Project settings read and write.");
  // Discard readline's terminal echo, including pasted text. No token in argv, files or shell history.
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const terminal = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  terminal.on("SIGINT", () => terminal.close());
  try {
    process.stdout.write("Personal access token (hidden) > ");
    const token = (await terminal.question("")).trim();
    console.log();
    const result = await setupProject(ref, token, async ({ migrate, fields }) => {
      if (migrate) console.log("Create public.exercises and public.sessions with participant-only access.");
      if (fields.length) console.log("Update these project-wide Auth settings:", fields.join(", "));
      process.stdout.write("Apply to " + ref + "? Type yes to proceed > ");
      const answer = await terminal.question("");
      console.log();
      return answer.trim() === "yes";
    });
    console.log(result.migrated ? "Migration applied." : "Matching tables already present.");
    console.log(result.updatedAuth ? "Email sign-in settings updated." : "Email sign-in settings already present.");
    if (!result.hasSmtp) console.log("No custom SMTP detected. Test with a Supabase team member's own email first.");
    console.log("You can now revoke the temporary token.");
  } finally {
    terminal.close();
  }
}
