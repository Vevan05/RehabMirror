import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookieName, reply } from "./supabase";

export const verifierCookie = "rehab_verifier";

function cookieOptions(request: NextRequest) {
  return { httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax" } as const;
}

export function emailChallenge(request: NextRequest) {
  // PKCE binds the emailed link to this browser. Only the challenge goes to /otp.
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const result = reply({ sent: true });
  result.cookies.set(verifierCookie, verifier, {
    ...cookieOptions(request), path: "/api/account", maxAge: 3600,
  });
  return { challenge, result };
}

export function clearVerifier(result: NextResponse) {
  result.cookies.set(verifierCookie, "", { path: "/api/account", httpOnly: true, maxAge: 0 });
}

export function returnToApp(destination: "/tracker" | "/login?link=invalid" | "/login?link=unavailable") {
  return new NextResponse(null, {
    status: 303,
    headers: { Location: destination, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function signInResponse(request: NextRequest, response: Response, viaLink = false) {
  const { access_token: token, expires_in: lifetime, user } = await response.json();
  if (!token || !Number.isFinite(lifetime) || lifetime <= 0 || !user?.id || !user.email) {
    throw new Error("Incomplete session");
  }
  const result = viaLink ? returnToApp("/tracker") : reply({ user: { id: user.id, email: user.email } });
  result.cookies.set(cookieName, token, { ...cookieOptions(request), path: "/api", maxAge: lifetime });
  clearVerifier(result);
  return result;
}
