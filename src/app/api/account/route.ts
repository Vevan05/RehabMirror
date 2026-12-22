import type { NextRequest } from "next/server";
import { clearVerifier, emailChallenge, signInResponse } from "../../../lib/server/emailSession";
import { configuration, cookieName, currentUser, failure, reply, supabase, validWrite } from "../../../lib/server/supabase";

export async function GET(request: NextRequest) {
  const config = configuration();
  const token = request.cookies.get(cookieName)?.value;
  try {
    const user = config && token ? await currentUser(config, token) : null;
    return reply({ configured: !!config, user });
  } catch {
    return failure("Could not check your account. Try again.", 503);
  }
}

export async function POST(request: NextRequest) {
  if (!validWrite(request)) return failure("Invalid request.", 403);
  const config = configuration();
  if (!config) return failure("Accounts are not configured.", 503);
  const data = await request.json().catch(() => null);
  const email = typeof data?.email === "string" ? data.email.trim() : "";
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return failure("Enter a valid email address.", 400);
  const mode = data.mode ?? "login";
  if (mode !== "login" && mode !== "signup") return failure("Choose sign in or sign up.", 400);
  const code = data.code;
  if (code !== undefined && (typeof code !== "string" || !/^\d{6,10}$/.test(code))) {
    return failure("Enter the numeric code from your email.", 400);
  }
  try {
    const pending = code ? null : emailChallenge(request);
    const origin = request.headers.get("origin") || request.nextUrl.origin;
    const redirect = encodeURIComponent(origin + "/api/account/callback");
    const response = pending
      ? await supabase(config, "/auth/v1/otp?redirect_to=" + redirect, undefined, {
        email, create_user: mode === "signup", code_challenge: pending.challenge, code_challenge_method: "s256",
      })
      : await supabase(config, "/auth/v1/verify", undefined, { email, token: code, type: "email" });
    if (response.status === 429) return failure("Too many attempts. Wait a moment before retrying.", 429);
    if (response.status >= 500) return failure("The email service is unavailable. Please try again later.", 503);
    if (!response.ok) {
      if (code) return failure("That code is invalid or expired.", 400);
      // Translate only known provider codes. Never forward raw provider details to the browser.
      const reason = (await response.json().catch(() => null))?.code;
      if (reason === "email_address_not_authorized") {
        return failure("Email delivery is limited to the project team. Ask the project owner to configure SMTP.", 403);
      }
      if (reason === "email_provider_disabled" || reason === "otp_disabled" ||
          (reason === "signup_disabled" && mode === "signup")) {
        return failure("Email sign-in is disabled for this project. Check the Supabase Auth settings.", 503);
      }
      return failure(mode === "login" ? "Unable to send the email. Check your email address or sign up first."
        : "Unable to send the email. Check your email address and try again.", 400);
    }
    if (pending) return pending.result;
    return await signInResponse(request, response);
  } catch {
    return failure("Unable to reach the sign-in service.", 503);
  }
}

export async function DELETE(request: NextRequest) {
  if (!validWrite(request)) return failure("Invalid request.", 403);
  const config = configuration();
  const token = request.cookies.get(cookieName)?.value;
  // Remove the local credential even if the remote sign-out request fails.
  const result = reply({ user: null });
  clearVerifier(result);
  result.cookies.set(cookieName, "", { path: "/api", httpOnly: true, maxAge: 0 });
  if (config && token) {
    await supabase(config, "/auth/v1/logout?scope=local", token, {}).catch(() => null);
  }
  return result;
}
