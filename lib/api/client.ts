"use client";

import { ApiError, unwrap, type ApiResult } from "./envelope";

/**
 * Browser-side fetch to the backend via the Next.js pass-through (/api/backend/...).
 *
 * On 401 it refreshes once and retries. Refresh is single-flight within a tab (shared promise)
 * and serialized across tabs (Web Locks), and the refresh route itself skips rotation when the
 * cookie is already fresh, so concurrent requests never present the same refresh token twice.
 */

type Query = Record<string, string | number | boolean | null | undefined>;

export type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: Query;
  body?: unknown;
  form?: FormData;
  signal?: AbortSignal;
};

/** "rejected" means the session is over; "unavailable" means try again later (backend asleep or down). */
export type RefreshOutcome = "ok" | "rejected" | "unavailable";

let refreshing: Promise<RefreshOutcome> | null = null;

async function doRefresh(): Promise<RefreshOutcome> {
  const run = async (): Promise<RefreshOutcome> => {
    const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
    if (res.ok) return "ok";
    return res.status === 401 || res.status === 403 ? "rejected" : "unavailable";
  };
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks ? locks.request("semr-token-refresh", run) : run();
}

export function refreshSession(): Promise<RefreshOutcome> {
  if (!refreshing) {
    refreshing = doRefresh()
      .catch((): RefreshOutcome => "unavailable")
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

function buildUrl(path: string, query?: Query): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }
  const q = qs.toString();
  return `/api/backend${path.startsWith("/") ? path : `/${path}`}${q ? `?${q}` : ""}`;
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { accept: "application/json" };
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  return fetch(buildUrl(path, opts.query), {
    method: opts.method ?? (body ? "POST" : "GET"),
    headers,
    body,
    credentials: "same-origin",
    signal: opts.signal,
    cache: "no-store",
  });
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await send(path, opts);
    if (res.status === 401) {
      const outcome = await refreshSession();
      if (outcome === "ok") res = await send(path, opts);
      else if (outcome === "unavailable") {
        // Keep the user signed in: the session may be fine once the server answers again.
        throw new ApiError(503, {
          code: "BACKEND_UNAVAILABLE",
          message: "The records server is unavailable right now. It may be starting up, so please try again in a minute.",
        });
      }
    }
  } catch (e) {
    if ((e as Error)?.name === "AbortError" || e instanceof ApiError) throw e;
    throw new ApiError(0, null);
  }
  if (res.status === 401) {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    // A full reload on purpose: the session is gone, so all client state should be dropped.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?next=${next}`);
  }
  return unwrap<T>(res);
}

/** Convenience: returns just `data`. */
export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  return (await apiRequest<T>(path, opts)).data;
}
