"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiUrl } from "./env";
import { clearSession, readSession, safeNextPath, writeSession, type TokenPair } from "./session";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; ok?: boolean; message?: string };

type Envelope<T> = {
  success: boolean;
  data: T | null;
  error?: { code: string; message: string; details?: unknown } | null;
};

async function call<T>(path: string, init: { body?: unknown; token?: string | null; method?: string }) {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  try {
    const res = await fetch(apiUrl(path), {
      method: init.method ?? "POST",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as Envelope<T> | null;
    return { status: res.status, body };
  } catch {
    return { status: 0, body: null };
  }
}

function fieldErrorsOf(details: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (Array.isArray(details)) {
    for (const d of details as Array<{ loc?: unknown[]; msg?: string }>) {
      const key = (d.loc ?? []).filter((p) => p !== "body").join(".");
      if (key && !out[key]) out[key] = String(d.msg ?? "Invalid value").replace(/^Value error, /, "");
    }
  }
  return out;
}

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

// ------------------------------------------------------------------ login / logout

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const username = str(form, "username").trim();
  const password = str(form, "password");
  if (!username || !password) return { error: "Enter your username and password." };

  const { status, body } = await call<TokenPair>("/auth/login", { body: { username, password } });
  if (status === 0) return { error: "Cannot reach the records server. Is the backend running?" };
  if (status === 429) return { error: "Too many sign-in attempts. Please wait a few minutes and try again." };
  if (status !== 200 || !body?.data) {
    // Deliberately generic: the backend does not reveal whether the user exists or is locked.
    return { error: "Invalid username or password." };
  }
  writeSession(await cookies(), body.data);
  redirect(safeNextPath(str(form, "next")));
}

export async function logoutAction(): Promise<void> {
  const store = await cookies();
  const s = readSession(store);
  if (s.access || s.refresh) {
    await call("/auth/logout", { token: s.access, body: s.refresh ? { refresh_token: s.refresh } : undefined });
  }
  clearSession(store);
  redirect("/login");
}

export async function logoutAllAction(): Promise<void> {
  const store = await cookies();
  const s = readSession(store);
  if (s.access) await call("/auth/logout-all", { token: s.access });
  clearSession(store);
  redirect("/login?signedOut=all");
}

// ------------------------------------------------------------------ passwords

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const current_password = str(form, "current_password");
  const new_password = str(form, "new_password");
  if (new_password !== str(form, "confirm_password")) {
    return { fieldErrors: { confirm_password: "Passwords do not match." } };
  }
  const store = await cookies();
  const { status, body } = await call("/auth/change-password", {
    token: readSession(store).access,
    body: { current_password, new_password },
  });
  if (status === 200) {
    // The backend revokes every session after a password change.
    clearSession(store);
    redirect("/login?signedOut=password");
  }
  if (status === 401) return { error: "Your session has expired. Please sign in again." };
  const err = body?.error;
  if (err?.code === "INVALID_CURRENT_PASSWORD") return { fieldErrors: { current_password: err.message } };
  const fe = fieldErrorsOf(err?.details);
  if (Object.keys(fe).length) return { fieldErrors: fe };
  return { fieldErrors: { new_password: err?.message || "Password change failed." } };
}

export async function requestResetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const username = str(form, "username").trim();
  if (!username) return { fieldErrors: { username: "Enter your username." } };
  const { status } = await call("/auth/password-reset/request", { body: { username } });
  if (status === 429) return { error: "Too many requests. Please wait and try again." };
  if (status === 0) return { error: "Cannot reach the records server." };
  // Always the same answer (prevents account enumeration).
  return {
    ok: true,
    message: "If the account exists, a reset token has been issued. Ask your administrator or check the delivery channel.",
  };
}

export async function confirmResetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const token = str(form, "token").trim();
  const new_password = str(form, "new_password");
  if (new_password !== str(form, "confirm_password")) {
    return { fieldErrors: { confirm_password: "Passwords do not match." } };
  }
  const { status, body } = await call("/auth/password-reset/confirm", { body: { token, new_password } });
  if (status === 200) redirect("/login?signedOut=reset");
  if (status === 429) return { error: "Too many requests. Please wait and try again." };
  const err = body?.error;
  const fe = fieldErrorsOf(err?.details);
  if (Object.keys(fe).length) return { fieldErrors: fe };
  if (err?.code === "INVALID_RESET_TOKEN") return { fieldErrors: { token: err.message } };
  return { fieldErrors: { new_password: err?.message || "Password reset failed." } };
}
