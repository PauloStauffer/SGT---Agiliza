import { ApiError, apiRequest, setAuthToken } from "@/lib/api";

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  course?: string | null | undefined;
  bio?: string | null | undefined;
  timeZone?: string | undefined;
  language?: string | undefined;
};

export type AuthField = "name" | "email" | "password";
const isAuthField = (field: string | undefined): field is AuthField =>
  field === "name" || field === "email" || field === "password";

export class AuthApiError extends Error {
  readonly field: AuthField | undefined;
  constructor(message: string, field?: AuthField) {
    super(message);
    this.name = "AuthApiError";
    this.field = field;
  }
}

async function requestAuth(
  endpoint: "login" | "register",
  payload: Record<string, string>,
): Promise<AuthUser> {
  let result: { user?: AuthUser; token?: string };
  try {
    result = await apiRequest<{ user: AuthUser; token: string }>(`/api/auth/${endpoint}`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      throw new AuthApiError(error.message, isAuthField(error.field) ? error.field : undefined);
    }
    throw new AuthApiError(
      error instanceof Error ? error.message : "Não foi possível conectar ao servidor. Tente novamente.",
    );
  }

  if (!result.user || !result.token) {
    throw new AuthApiError("O servidor retornou uma resposta inválida.");
  }

  setAuthToken(result.token);
  return result.user;
}

export function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}) {
  return requestAuth("register", payload);
}

export function loginUser(payload: { email: string; password: string }) {
  return requestAuth("login", payload);
}
