import type { NextRequest } from "next/server";
import { returnToApp, signInResponse, verifierCookie } from "../../../../lib/server/emailSession";
import { configuration, supabase } from "../../../../lib/server/supabase";

export async function GET(request: NextRequest) {
  const config = configuration();
  if (!config) return returnToApp("/login?link=unavailable");
  const code = request.nextUrl.searchParams.get("code");
  const verifier = request.cookies.get(verifierCookie)?.value;
  if (!code || !verifier || request.nextUrl.searchParams.has("error")) return returnToApp("/login?link=invalid");

  try {
    const response = await supabase(config, "/auth/v1/token?grant_type=pkce", undefined, {
      auth_code: code, code_verifier: verifier,
    });
    if (!response.ok) return returnToApp(response.status >= 500 ? "/login?link=unavailable" : "/login?link=invalid");
    return await signInResponse(request, response, true);
  } catch {
    return returnToApp("/login?link=unavailable");
  }
}
