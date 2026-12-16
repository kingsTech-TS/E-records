import { NextRequest, NextResponse } from "next/server";
import { clearSession, isSameOrigin, readSession, refreshTokensOnce, writeSession } from "@/lib/session";

/**
 * Called by the browser (lib/api/client.ts) after a 401. Rotation is idempotent from the client's
 * point of view: if another tab or the proxy already refreshed (fresh cookie present), nothing is rotated.
 * This matters because the backend revokes the whole session when an old refresh token is reused.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const session = readSession(request.cookies);
  if (session.accessFresh) {
    return NextResponse.json({ ok: true, rotated: false }, { headers: { "cache-control": "no-store" } });
  }
  if (!session.refresh) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const pair = await refreshTokensOnce(session.refresh);
  if (!pair) {
    const res = NextResponse.json({ ok: false }, { status: 401 });
    clearSession(res.cookies);
    return res;
  }
  const res = NextResponse.json({ ok: true, rotated: true }, { headers: { "cache-control": "no-store" } });
  writeSession(res.cookies, pair);
  return res;
}
