export interface JsonResponse {
  status: number;
  data: Record<string, any>;
}

const sessionTokens = new Map<string, Map<string, string>>();

function householdIdFromPath(base: string, path: string): string | undefined {
  const url = new URL(`${base}${path}`);
  return url.searchParams.get("householdId") ?? undefined;
}

function householdIdFromBody(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  const householdId = (body as { householdId?: unknown }).householdId;
  return typeof householdId === "string" ? householdId : undefined;
}

function headersFor(base: string, path: string, body: unknown, headers: HeadersInit): Headers {
  const result = new Headers(headers);
  const householdId = householdIdFromBody(body) ?? householdIdFromPath(base, path);
  const token = householdId ? sessionTokens.get(base)?.get(householdId) : undefined;
  if (token) result.set("authorization", `Bearer ${token}`);
  return result;
}

function rememberSession(base: string, data: Record<string, any>): void {
  const householdId = data.household?.id;
  const token = data.sessionToken;
  if (typeof householdId !== "string" || typeof token !== "string") return;
  const tokens = sessionTokens.get(base) ?? new Map<string, string>();
  tokens.set(householdId, token);
  sessionTokens.set(base, tokens);
}

export async function sendJson(
  base: string,
  path: string,
  body: unknown,
  method = "POST",
): Promise<JsonResponse> {
  const init: RequestInit = {
    method,
    headers: { "content-type": "application/json" },
  };
  if (method !== "GET" && body !== undefined) init.body = JSON.stringify(body);
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: headersFor(base, path, body, init.headers ?? {}),
  });
  const data = await res.json();
  rememberSession(base, data as Record<string, any>);
  return { status: res.status, data: data as Record<string, any> };
}

export function postJson(base: string, path: string, body: unknown): Promise<JsonResponse> {
  return sendJson(base, path, body);
}

export async function getJson(base: string, path: string): Promise<JsonResponse> {
  const res = await fetch(`${base}${path}`, {
    headers: headersFor(base, path, undefined, {}),
  });
  const data = await res.json();
  rememberSession(base, data as Record<string, any>);
  return { status: res.status, data: data as Record<string, any> };
}
