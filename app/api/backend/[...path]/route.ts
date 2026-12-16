import { NextRequest, NextResponse } from "next/server";
import { apiUrl, backendSignal, isTimeout } from "@/lib/env";
import { clientHeaders, COOKIE, isSameOrigin } from "@/lib/session";

/**
 * Authenticated pass-through to the FastAPI backend: /api/backend/<path> → {API_BASE_URL}/api/v1/<path>.
 * The access token is read from the httpOnly cookie and attached here, so it never reaches the browser.
 */

// Token-issuing and token-consuming auth routes go through Server Actions / the refresh route instead,
// so refresh tokens can never be read from a JS response.
const ALLOWED_AUTH = new Set(["auth/me"]);
const SEGMENT = /^[A-Za-z0-9._-]+$/;

async function forward(request: NextRequest, ctx: RouteContext<"/api/backend/[...path]">) {
  const { path } = await ctx.params;
  if (!path.length || path.some((s) => !SEGMENT.test(s) || s === "." || s === "..")) {
    return error(404, "NOT_FOUND", "Not found.");
  }
  const joined = path.join("/");
  if (joined.startsWith("auth/") && !ALLOWED_AUTH.has(joined)) {
    return error(404, "NOT_FOUND", "Not found.");
  }
  if (!isSameOrigin(request)) {
    return error(403, "FORBIDDEN_ORIGIN", "Cross-origin request rejected.");
  }

  const token = request.cookies.get(COOKIE.access)?.value;
  if (!token) return error(401, "UNAUTHORIZED", "Authentication required.");

  const headers = new Headers({ ...clientHeaders(request.headers), authorization: `Bearer ${token}`, accept: "application/json" });
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType); // keeps the multipart boundary

  const hasBody = !["GET", "HEAD"].includes(request.method);
  let upstream: Response;
  try {
    upstream = await fetch(apiUrl(`/${joined}`) + request.nextUrl.search, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: backendSignal(),
    });
  } catch (e) {
    if (isTimeout(e)) {
      return error(504, "BACKEND_TIMEOUT", "The records server took too long to respond. It may be starting up; try again shortly.");
    }
    return error(502, "BACKEND_UNREACHABLE", "Cannot reach the records server.");
  }
  // Never relay a redirect: it could point the browser somewhere other than this app.
  if (upstream.status >= 300 && upstream.status < 400) {
    return error(502, "BACKEND_REDIRECT", "The records server returned an unexpected redirect.");
  }

  const out = new NextResponse(upstream.body, { status: upstream.status });
  for (const h of ["content-type", "x-request-id"]) {
    const v = upstream.headers.get(h);
    if (v) out.headers.set(h, v);
  }
  out.headers.set("cache-control", "no-store");
  return out;
}

function error(status: number, code: string, message: string) {
  return NextResponse.json(
    { success: false, data: null, error: { code, message }, request_id: null },
    { status, headers: { "cache-control": "no-store" } },
  );
}

export { forward as GET, forward as POST, forward as PATCH, forward as PUT, forward as DELETE };
