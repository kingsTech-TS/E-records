/** The backend's response envelope (see E-records-BD/docs/API.md). Shared by server and client. */

export type PageMeta = { page: number; page_size: number; total: number; pages: number };

export type ApiErrorBody = {
  code: string;
  message: string;
  details?: unknown;
};

export type ApiEnvelope<T> = {
  success: boolean;
  data: T | null;
  meta?: PageMeta | null;
  error?: ApiErrorBody | null;
  request_id?: string | null;
};

export type ApiResult<T> = { data: T; meta: PageMeta | null };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId: string | null;

  constructor(status: number, body: Partial<ApiErrorBody> | null | undefined, requestId?: string | null) {
    super(body?.message || defaultMessage(status));
    this.name = "ApiError";
    this.status = status;
    this.code = body?.code || `HTTP_${status}`;
    this.details = body?.details ?? null;
    this.requestId = requestId ?? null;
  }
}

function defaultMessage(status: number): string {
  switch (status) {
    case 0:
      return "Cannot reach the server. Check your connection.";
    case 401:
      return "Your session has expired. Please sign in again.";
    case 403:
      return "You do not have permission to do this.";
    case 404:
      return "Not found.";
    case 409:
      return "This conflicts with the current state of the record.";
    case 413:
      return "The file is too large.";
    case 415:
      return "This file type is not allowed.";
    case 422:
      return "Some fields are invalid. Please check the form.";
    case 429:
      return "Too many attempts. Please wait a moment and try again.";
    case 503:
      return "This service is not available right now.";
    default:
      return status >= 500 ? "The server encountered an error." : "Request failed.";
  }
}

/** Parses a fetch Response carrying the envelope; throws ApiError on failure. */
export async function unwrap<T>(res: Response): Promise<ApiResult<T>> {
  const requestId = res.headers.get("x-request-id");
  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await res.json()) as ApiEnvelope<T>;
  } catch {
    body = null;
  }
  if (!res.ok || !body || body.success === false) {
    throw new ApiError(res.status, body?.error, body?.request_id ?? requestId);
  }
  return { data: body.data as T, meta: body.meta ?? null };
}

/** Field errors from a 422: the backend sends details = [{loc: ["body", "field", ...], msg, type}]. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || err.status !== 422 || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const e of err.details as Array<{ loc?: unknown[]; msg?: string }>) {
    const loc = (e.loc ?? []).filter((p) => p !== "body" && p !== "query").join(".");
    if (loc && !out[loc]) out[loc] = String(e.msg ?? "Invalid value").replace(/^Value error, /, "");
  }
  return out;
}

/** One readable line for a toast, including field errors from a 422. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const fields = fieldErrors(err);
    const keys = Object.keys(fields);
    if (keys.length) return keys.map((k) => `${k.replace(/_/g, " ")}: ${fields[k]}`).join("; ");
    return err.message;
  }
  return err instanceof Error ? err.message : "Something went wrong.";
}
