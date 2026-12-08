const API_BASE_URL = (import.meta.env["VITE_API_URL"] ?? "").replace(/\/$/, "");
const SESSION_KEY = "agiliza_token";

export class ApiError extends Error {
  readonly status: number;
  readonly field: string | undefined;

  constructor(message: string, status: number, field?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.field = field;
  }
}

export function getAuthToken() {
  return typeof window === "undefined" ? null : window.localStorage.getItem(SESSION_KEY);
}

export function setAuthToken(token: string) {
  window.localStorage.setItem(SESSION_KEY, token);
}

export function clearAuthToken() {
  if (typeof window !== "undefined") window.localStorage.removeItem(SESSION_KEY);
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body != null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError("NÃ£o foi possÃ­vel conectar ao servidor. Tente novamente.", 0);
  }

  if (response.status === 204) return undefined as T;

  let result: { message?: string; field?: string } & Record<string, unknown> | null;
  try {
    result = await response.json();
  } catch {
    result = null;
  }
  if (!response.ok) {
    if (response.status === 401) clearAuthToken();
    throw new ApiError(
      result?.message ?? "NÃ£o foi possÃ­vel concluir a solicitaÃ§Ã£o.",
      response.status,
      result?.field,
    );
  }
  if (result === null) {
    throw new ApiError("O servidor retornou uma resposta invÃ¡lida.", response.status);
  }
  return result as T;
}
