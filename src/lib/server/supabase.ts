import { NextResponse, type NextRequest } from "next/server";

export const cookieName = "rehab_access";

export function configuration() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key?.startsWith("sb_publishable_")) return null;
  try {
    const parsed = new URL(url);
    if (parsed.origin !== url || (parsed.protocol !== "https:" &&
        !["http://localhost", "http://127.0.0.1"].includes(parsed.protocol + "//" + parsed.hostname))) return null;
    return { url, key };
  } catch {
    return null;
  }
}

export function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function failure(message: string, status: number) {
  return reply({ error: message }, status);
}

export function expired() {
  return failure("Your sign-in expired. Sign in again to continue.", 401);
}

// Require an application-specific header on writes so a cross-site form cannot submit them.
export function validWrite(request: NextRequest) {
  const origin = request.headers.get("origin");
  // NextURL normalizes loopback addresses to localhost. Browsers keep the original host.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  return request.headers.get("x-rehabmirror") === "1" &&
    (!origin || origin === request.nextUrl.protocol + "//" + host);
}

type Config = NonNullable<ReturnType<typeof configuration>>;

export async function supabase(config: Config, path: string, token?: string,
  body?: object, prefer?: string, method = body ? "POST" : "GET") {
  return fetch(config.url + path, {
    method,
    headers: {
      apikey: config.key,
      ...(token && { Authorization: "Bearer " + token }),
      ...(body && { "Content-Type": "application/json" }),
      ...(prefer && { Prefer: prefer }),
    },
    body: body && JSON.stringify(body),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
}

export async function currentUser(config: Config, token: string) {
  const response = await supabase(config, "/auth/v1/user", token);
  if ([401, 403].includes(response.status)) return null;
  if (!response.ok) throw new Error("Account unavailable");
  const { id, email } = await response.json();
  if (typeof id !== "string" || typeof email !== "string") return null;
  return { id, email };
}

// Only the authenticated identity can authorize a request. The header detects
// stale tabs after an account change and never grants a role.
export async function withAccount(request: NextRequest, run: (context: {
  config: Config; token: string; userId: string;
}) => Promise<NextResponse>) {
  if (request.method !== "GET" && !validWrite(request)) return failure("Invalid request.", 403);
  const config = configuration();
  if (!config) return failure("Accounts are not configured.", 503);
  const token = request.cookies.get(cookieName)?.value;
  if (!token) return expired();
  try {
    const user = await currentUser(config, token);
    if (!user || request.headers.get("x-participant") !== user.id) return expired();
    return await run({ config, token, userId: user.id });
  } catch {
    return failure("The account service is unavailable. Please retry.", 503);
  }
}
