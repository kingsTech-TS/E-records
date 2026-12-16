import "server-only";

/**
 * The one place the backend base URL is read. Server-only on purpose: the browser talks to
 * the Next.js server (see app/api/backend), never to the FastAPI backend directly.
 */
function readBaseUrl(): string {
  const raw = process.env.API_BASE_URL?.trim();
  if (!raw) {
    throw new Error(
      "API_BASE_URL is not set. Copy .env.example to .env and point it at the SEMRMS backend, e.g. API_BASE_URL=https://your-backend.onrender.com or http://localhost:8000",
    );
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`API_BASE_URL is not a valid URL: "${raw}"`);
  }
  // Tokens and patient data travel on this connection: plain HTTP is only acceptable to this machine.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error(`API_BASE_URL must use https:// for a non-local backend (got "${raw}").`);
  }
  if (url.username || url.password) {
    throw new Error("API_BASE_URL must not contain credentials.");
  }
  return raw.replace(/\/+$/, "");
}

/**
 * Upper bound for one backend call. Generous because a sleeping free-tier host (e.g. Render)
 * can take close to a minute to wake; without a bound a request could hang indefinitely.
 */
export const BACKEND_TIMEOUT_MS = 70_000;

export function backendSignal(): AbortSignal {
  return AbortSignal.timeout(BACKEND_TIMEOUT_MS);
}

/** True for the error fetch throws when backendSignal() fires. */
export function isTimeout(err: unknown): boolean {
  return err instanceof DOMException && (err.name === "TimeoutError" || err.name === "AbortError");
}

export function apiBaseUrl(): string {
  return readBaseUrl();
}

/** Full URL of a backend /api/v1 path, e.g. apiUrl("/auth/me"). */
export function apiUrl(path: string): string {
  return `${readBaseUrl()}/api/v1${path.startsWith("/") ? path : `/${path}`}`;
}
