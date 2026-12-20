import { API_ENABLED } from "./config";

// Browser-side client for the Django API. Calls go to /api/v1/<path> on this site; next.config.ts forwards them to
// Django and adds Django's trailing slash. Every error has the API's one shape: { message, code, errors }.

export type FieldErrors = Record<string, string>;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors: FieldErrors;
  readonly body: Record<string, unknown>;

  constructor(status: number, body: Record<string, unknown>) {
    super(typeof body.message === "string" ? body.message : "Something went wrong. Please try again.");
    this.status = status;
    this.code = typeof body.code === "string" ? body.code : "error";
    this.errors = isRecord(body.errors) ? (body.errors as FieldErrors) : {};
    this.body = body;
  }
}

/** Network failures (offline, server down) come back as status 0. */
export const NETWORK_ERROR = "We couldn’t reach GlowNomi. Check your connection and try again.";

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; form?: FormData; signal?: AbortSignal };

const SAFE = new Set(["GET", "HEAD"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

let csrfRequest: Promise<void> | null = null;

async function csrfToken(): Promise<string> {
  const existing = readCookie("csrftoken");
  if (existing) return existing;
  csrfRequest ??= fetch("/api/v1/auth/csrf", { credentials: "same-origin" }).then(() => undefined);
  await csrfRequest;
  csrfRequest = null;
  return readCookie("csrftoken") ?? "";
}

export function apiUrl(path: string, query?: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, item);
  }
  const search = params.toString();
  return `/api/v1/${path.replace(/^\/+|\/+$/g, "")}${search ? `?${search}` : ""}`;
}

export async function api<T>(path: string, { method = "GET", body, form, signal }: Options = {}): Promise<T> {
  if (!API_ENABLED) throw new ApiError(0, { message: "The GlowNomi API isn’t enabled in this build.", code: "disabled" });
  const headers: Record<string, string> = { Accept: "application/json" };
  if (!SAFE.has(method)) headers["X-CSRFToken"] = await csrfToken();
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(path.startsWith("/api/") ? path : apiUrl(path), {
      method,
      headers,
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
      credentials: "same-origin",
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, { message: NETWORK_ERROR, code: "network" });
  }
  if (response.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (isRecord(data) && typeof data.message === "string") throw new ApiError(response.status, data);
    // Not the API's JSON: Django crashed with an HTML page, or the Next.js proxy couldn't reach Django at all.
    const message =
      response.status >= 500
        ? `The server couldn’t answer (error ${response.status}). If you’re running GlowNomi yourself, check that Django is running and look at its terminal for the error.`
        : `The request failed (error ${response.status}).`;
    throw new ApiError(response.status, { message, code: `http_${response.status}` });
  }
  return data as T;
}

// ---- session -------------------------------------------------------------------------------------------------

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  plan: "free" | "premium";
  planLabel: string;
  isStaff: boolean;
  staffRole: "owner" | "catalog" | "content" | "viewer" | null;
  joinedAt: string;
};
export type Session = { authenticated: boolean; user: SessionUser | null };

type SessionListener = (session: Session | null) => void;
const sessionListeners = new Set<SessionListener>();
let current: Session | null = null;
let sessionRequest: Promise<Session> | null = null;

export function getSession(refresh = false): Promise<Session> {
  if (!refresh && current) return Promise.resolve(current);
  if (!refresh && sessionRequest) return sessionRequest;
  sessionRequest = api<Session>("auth/session")
    .then((session) => {
      setSession(session);
      return session;
    })
    .finally(() => {
      sessionRequest = null;
    });
  return sessionRequest;
}

export function setSession(session: Session): void {
  current = session;
  sessionListeners.forEach((listener) => listener(session));
}

export function currentSession(): Session | null {
  return current;
}

export function onSessionChange(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}
