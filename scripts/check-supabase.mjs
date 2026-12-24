// Read-only by default. No mode sends email or retrieves participant results.
const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

async function request(path) {
  const response = await fetch(url + path, {
    headers: { apikey: key },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function check() {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url ?? "") || !key?.startsWith("sb_publishable_")) {
    throw new Error("Set the hosted project URL and publishable key in .env.local first.");
  }
  let auth = await request("/auth/v1/settings");
  if (!auth.response.ok || !auth.body?.external) {
    throw new Error(`Unable to verify the Supabase project and key (HTTP ${auth.response.status}).`);
  }
  console.log("Supabase accepted the project URL and publishable key.");
  if (process.argv.includes("--setup")) {
    const { configure } = await import("./setup-terminal.mjs");
    await configure(new URL(url).hostname.split(".")[0]);
    auth = await request("/auth/v1/settings");
  }
  if (!auth.body?.external?.email || auth.body.disable_signup || auth.body.mailer_autoconfirm) {
    throw new Error("Verify email authentication, new user sign-ups and email confirmation in Supabase Auth.");
  }
  console.log("Email authentication and sign-ups are enabled.");
  if (process.argv.includes("--gmail")) {
    const { configureGmail } = await import("./setup-terminal.mjs");
    await configureGmail(new URL(url).hostname.split(".")[0]);
    return;
  }

  for (const name of ["sessions", "assignments", "review_links"]) {
    const table = await request("/rest/v1/" + name + "?select=id&limit=0");
    if (table.response.status === 404) {
      throw new Error(`Table ${name} unavailable. Check the Data API and run npm run supabase:setup.`);
    }
    if (table.body?.code !== "42501" || ![401, 403].includes(table.response.status)) {
      throw new Error(`Expected guest access to ${name} to be denied (HTTP ${table.response.status}). Check grants and migrations.`);
    }
  }
  console.log("Guest access to session and assignment tables was denied as expected.");
  console.log("Sign up and enter the latest email code or open the link in the same browser. Verify saving and private history separately.");
}

check().catch(error => {
  console.error(error.cause?.code ? "Connection failed (" + error.cause.code + "). Check the URL and network." : error.message);
  process.exitCode = 1;
});
