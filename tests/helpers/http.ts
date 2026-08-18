export interface JsonResponse {
  status: number;
  data: Record<string, any>;
}

export async function postJson(base: string, path: string, body: unknown): Promise<JsonResponse> {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}

export async function getJson(base: string, path: string): Promise<JsonResponse> {
  const res = await fetch(`${base}${path}`);
  const data = await res.json();
  return { status: res.status, data: data as Record<string, any> };
}
