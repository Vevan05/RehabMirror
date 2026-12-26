// Keep build validation and runtime account detection in sync. Missing keys
// support guest-only installs. Never log the values when rejecting a build.
export function readConfiguration(env) {
  const url = env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key || !/^sb_publishable_[\w-]+$/.test(key)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.origin !== url || (parsed.protocol !== "https:" &&
        !["http://localhost", "http://127.0.0.1"].includes(parsed.protocol + "//" + parsed.hostname))) return null;
    return { url, key };
  } catch {
    return null;
  }
}

export function checkBuildConfiguration(env) {
  if (readConfiguration(env)) return;
  if (env.SUPABASE_URL || env.SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Provide a project origin and publishable key together.");
  }
  if (env.VERCEL_ENV === "production") {
    console.warn("No Supabase settings found. This deployment will run in guest mode only.");
  }
}
