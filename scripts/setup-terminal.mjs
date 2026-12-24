import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { setupProject } from "./supabase-setup.mjs";
import { setupGmail } from "./gmail-smtp.mjs";

async function withTerminal(ref, permissions, run) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Run setup in an interactive terminal.");
  console.log("Target Supabase project", ref);
  console.log("Create a temporary project-scoped token at https://supabase.com/dashboard/account/tokens");
  console.log(permissions);
  // Discard readline's terminal echo, including pasted text. No credentials in argv, files or shell history.
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const terminal = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  terminal.on("SIGINT", () => terminal.close());
  async function ask(prompt) {
    process.stdout.write(prompt + " > ");
    const answer = await terminal.question("");
    console.log();
    return answer.trim();
  }
  async function confirm() {
    return await ask("Apply to " + ref + "? Type yes to proceed") === "yes";
  }
  try {
    const token = await ask("Personal access token (hidden)");
    await run(token, ask, confirm);
  } finally {
    terminal.close();
    console.log("You can now revoke the temporary Supabase token.");
  }
}

export async function configure(ref) {
  const permissions = "Grant Database read only, plus Migrations, Auth config and Project settings read and write.";
  await withTerminal(ref, permissions, async (token, _ask, confirm) => {
    const result = await setupProject(ref, token, async ({ migrations, fields }) => {
      if (migrations.length) console.log("Apply database migrations", migrations.join(", "));
      if (fields.length) console.log("Update these project-wide Auth settings:", fields.join(", "));
      return confirm();
    });
    console.log(result.migrated ? "Database migrations applied." : "Matching tables already present.");
    console.log(result.updatedAuth ? "Email sign-in settings updated." : "Email sign-in settings already present.");
    if (!result.hasSmtp) console.log("No custom SMTP detected. Test with a Supabase team member's own email first.");
  });
}

export async function configureGmail(ref) {
  const permissions = "Grant Auth config and Project settings read and write.";
  await withTerminal(ref, permissions, async (token, ask, confirm) => {
    const sender = await ask("Gmail sender address (hidden until review)");
    console.log("Create an App Password at https://myaccount.google.com/apppasswords. Never enter your account password.");
    const password = await ask("Google App Password (hidden)");
    await setupGmail(ref, token, sender, password, async ({ sender, replaceSmtp, limit }) => {
      console.log(replaceSmtp ? "Replace the current SMTP credentials." : "Enable Gmail SMTP.");
      console.log("Send all Supabase Auth email for this project via RehabMirror <" + sender + ">.");
      console.log("Replace the sign-in and signup email subjects and templates with one-time codes.");
      if (limit) console.log("Raise the default project email limit from 2 to " + limit + " per hour.");
      return confirm();
    });
    console.log("Gmail sender settings and code templates verified. Keep the Google App Password active.");
    console.log("Delivery is untested. Request a code in RehabMirror and verify it in the app.");
  });
}
