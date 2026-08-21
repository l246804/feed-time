export interface JsonResponse {
  status: number;
  data: Record<string, any>;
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
  });
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}

export function postJson(base: string, path: string, body: unknown): Promise<JsonResponse> {
  return sendJson(base, path, body);
}

export async function getJson(base: string, path: string): Promise<JsonResponse> {
  const res = await fetch(`${base}${path}`);
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}
