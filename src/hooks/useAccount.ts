import { useCallback, useEffect, useState } from "react";

export type Participant = { id: string; email: string };
type Account = { configured: boolean; user: Participant | null };

export class AccountError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function requestAccount<T>(
  path: string, method = "GET", data?: object, userId?: string,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method, cache: "no-store",
    headers: {
      "X-RehabMirror": "1",
      ...(userId && { "X-Participant": userId }),
      ...(data && { "Content-Type": "application/json" }),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  const body = await response.json();
  if (!response.ok) throw new AccountError(body.error, response.status);
  return body;
}

export function accountMessage(error: unknown) {
  return error instanceof AccountError ? error.message : "Connection failed. Please try again.";
}

export function useAccount() {
  const [account, setAccount] = useState<Account | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    requestAccount<Account>("account").then(data => {
      if (cancelled) return;
      setAccount(data);
      const link = new URLSearchParams(window.location.search).get("link");
      if (link === "invalid") setMessage("This link expired or was opened in a different browser. Request a new email and open the latest link here.");
      if (link === "unavailable") setMessage("Could not reach the sign-in service. Try again shortly.");
    }).catch(() => {
      if (!cancelled) {
        setAccount({ configured: true, user: null });
        setMessage("Could not check your account. You can sign in again.");
      }
    });
    return () => { cancelled = true; };
  }, []);

  const change = useCallback((user: Participant | null, notice = "") => {
    setAccount({ configured: true, user });
    setMessage(notice);
  }, []);

  const expire = useCallback(() => {
    change(null, "Your account changed or expired. Sign in again to continue.");
  }, [change]);

  return { account, message, open, show: () => setOpen(true), hide: () => setOpen(false), change, expire };
}

export type AccountControls = ReturnType<typeof useAccount>;
