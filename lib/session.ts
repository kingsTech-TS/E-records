import "server-only";
import { apiUrl, backendSignal } from "./env";

/**
 * Session cookies. Tokens live only in httpOnly cookies and are attached server-side, so
 * browser JavaScript can never read them.
 *
 * - ACCESS: the 15-minute JWT access token
 * - REFRESH: the opaque refresh token (rotated on every refresh)
 * - EXPIRES: epoch ms when the access token expires, so refresh can happen proactively
 */
export const COOKIE = {
  access: "semr_at",
  refresh: "semr_rt",
  expires: "semr_exp",
} as const;

/** Refresh when the access token has less than this left. */
export const REFRESH_SKEW_MS = 60_000;

export type TokenPair = {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  refresh_expires_in: number;
};

/** Anything with a Next-style cookies.set(): next/headers cookies() or NextResponse.cookies. */
type CookieWriter = {
  set(name: string, value: string, options?: Record<string, unknown>): unknown;
};
type CookieReader = { get(name: string): { value: string } | undefined };

function baseOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function writeSession(cookies: CookieWriter, pair: TokenPair): void {
  const refreshAge = pair.refresh_expires_in;
  cookies.set(COOKIE.access, pair.access_token, baseOptions(pair.expires_in));
  cookies.set(COOKIE.refresh, pair.refresh_token, baseOptions(refreshAge));
  cookies.set(COOKIE.expires, String(Date.now() + pair.expires_in * 1000), baseOptions(refreshAge));
}

export function clearSession(cookies: CookieWriter): void {
  for (const name of Object.values(COOKIE)) cookies.set(name, "", { ...baseOptions(0), maxAge: 0 });
}

export function readSession(cookies: CookieReader) {
  const access = cookies.get(COOKIE.access)?.value || null;
  const refresh = cookies.get(COOKIE.refresh)?.value || null;
  const expiresAt = Number(cookies.get(COOKIE.expires)?.value || 0);
  return {
    access,
    refresh,
    expiresAt,
    /** True when there is a usable access token that is not about to expire. */
    accessFresh: Boolean(access) && expiresAt - Date.now() > REFRESH_SKEW_MS,
  };
}

/**
 * Headers that tell the backend who the real client is. Every backend call comes from this server,
 * so without them the backend's per-IP rate limits (login 5/min, refresh 30/min) would be shared by
 * all users, and the audit log would record this server's address for everyone.
 *
 * The IP is the right-most X-Forwarded-For entry, which is the one our own hosting proxy appended
 * (entries further left can be supplied by the client). Deploy behind a proxy that sets the header;
 * when it is absent nothing is forwarded.
 */
export function clientHeaders(incoming: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  const chain = incoming.get("x-forwarded-for")?.split(",").map((p) => p.trim()).filter(Boolean) ?? [];
  const ip = chain.at(-1) ?? incoming.get("x-real-ip")?.trim();
  if (ip && /^[0-9A-Fa-f:.]{2,45}$/.test(ip)) out["x-forwarded-for"] = ip;
  const ua = incoming.get("user-agent");
  if (ua) out["user-agent"] = ua.slice(0, 512);
  return out;
}

/**
 * "rejected": the refresh token is no good, so the session is over.
 * "unavailable": the backend could not answer (asleep, timed out, 5xx, rate limited). Keep the
 * session and let the caller retry, rather than signing the user out over a network blip.
 */
export type RefreshResult = { ok: true; pair: TokenPair } | { ok: false; reason: "rejected" | "unavailable" };

/** Calls the backend's rotating refresh. */
export async function refreshTokens(refreshToken: string, client: Record<string, string> = {}): Promise<RefreshResult> {
  let res: Response;
  try {
    res = await fetch(apiUrl("/auth/refresh"), {
      method: "POST",
      headers: { ...client, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      redirect: "manual",
      signal: backendSignal(),
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (res.status === 429 || res.status >= 500 || (res.status >= 300 && res.status < 400)) {
    return { ok: false, reason: "unavailable" };
  }
  if (!res.ok) return { ok: false, reason: "rejected" };
  const body = (await res.json().catch(() => null)) as { data?: TokenPair } | null;
  return body?.data ? { ok: true, pair: body.data } : { ok: false, reason: "unavailable" };
}

/**
 * Single-flight refresh, keyed by refresh token. Two requests arriving together with the same
 * (about to be rotated) refresh token share one backend call and get the same new pair; otherwise
 * the second call would present an already-used token and the backend would revoke the session.
 *
 * Lives on globalThis so the proxy bundle and the route-handler bundle share it in one Node process.
 * With several server instances, use sticky sessions (or a shared store) to keep this guarantee.
 */
type Inflight = { promise: Promise<RefreshResult>; expires: number };
const g = globalThis as typeof globalThis & { __semrRefresh?: Map<string, Inflight> };
const inflight = (g.__semrRefresh ??= new Map());
const SHARE_MS = 15_000;

export function refreshTokensOnce(refreshToken: string, client: Record<string, string> = {}): Promise<RefreshResult> {
  const now = Date.now();
  for (const [k, v] of inflight) if (v.expires < now) inflight.delete(k);
  const hit = inflight.get(refreshToken);
  if (hit) return hit.promise;
  const promise = refreshTokens(refreshToken, client).catch((): RefreshResult => ({ ok: false, reason: "unavailable" }));
  inflight.set(refreshToken, { promise, expires: now + SHARE_MS });
  // A failed attempt must not be shared for the whole window: let the next caller retry.
  void promise.then((r) => {
    if (!r.ok && r.reason === "unavailable") inflight.delete(refreshToken);
  });
  return promise;
}

/** Mutating requests from the browser must come from our own origin (CSRF defence in depth). */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.method === "GET" || request.method === "HEAD";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Only allow redirects back into this app (no protocol-relative or absolute URLs). */
export function safeNextPath(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
