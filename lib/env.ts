import "server-only";

/**
 * The one place the backend base URL is read. Server-only on purpose: the browser talks to
 * the Next.js server (see app/api/backend), never to the FastAPI backend directly.
 */
function readBaseUrl(): string {
  const raw = process.env.API_BASE_URL?.trim();
  if (!raw) {
    throw new Error(
      "API_BASE_URL is not set. Copy .env.example to .env and point it at the SEMRMS backend, e.g. API_BASE_URL=http://localhost:8000",
    );
  }
  try {
    new URL(raw);
  } catch {
    throw new Error(`API_BASE_URL is not a valid URL: "${raw}"`);
  }
  return raw.replace(/\/+$/, "");
}

export function apiBaseUrl(): string {
  return readBaseUrl();
}

/** Full URL of a backend /api/v1 path, e.g. apiUrl("/auth/me"). */
export function apiUrl(path: string): string {
  return `${readBaseUrl()}/api/v1${path.startsWith("/") ? path : `/${path}`}`;
}
