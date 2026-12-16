import { NextResponse, type NextRequest } from "next/server";
import { clearSession, clientHeaders, COOKIE, readSession, refreshTokensOnce, writeSession } from "@/lib/session";

/**
 * Route guard + proactive token refresh (Next 16 `proxy`, formerly middleware).
 *
 * Navigations are serialized per tab, so refreshing here, slightly before expiry, keeps parallel
 * client fetches from racing to rotate the same refresh token.
 */
const PUBLIC_PATHS = ["/login", "/reset-password"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // "/" is the public home page (exact match only).
  const isPublic = pathname === "/" || PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const session = readSession(request.cookies);

  if (isPublic) {
    if (session.refresh && pathname === "/login") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  const toLogin = () => {
    const url = new URL("/login", request.url);
    if (pathname !== "/" && pathname !== "/dashboard") url.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(url);
    clearSession(res.cookies);
    return res;
  };

  if (!session.refresh) return toLogin();
  if (session.accessFresh) return NextResponse.next();

  const result = await refreshTokensOnce(session.refresh, clientHeaders(request.headers));
  if (!result.ok) {
    // Only a rejected token ends the session. If the backend is just unavailable, render the page
    // anyway: its API calls will retry the refresh and show a "server unavailable" message.
    return result.reason === "rejected" ? toLogin() : NextResponse.next();
  }
  const pair = result.pair;

  // Make the new tokens visible to this request's render and to the browser.
  request.cookies.set(COOKIE.access, pair.access_token);
  request.cookies.set(COOKIE.refresh, pair.refresh_token);
  request.cookies.set(COOKIE.expires, String(Date.now() + pair.expires_in * 1000));
  const res = NextResponse.next({ request: { headers: request.headers } });
  writeSession(res.cookies, pair);
  return res;
}

export const config = {
  matcher: ["/((?!api|\\.well-known|_next/static|_next/image|favicon.ico|apple-icon$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
