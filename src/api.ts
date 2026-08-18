export interface BabyOption {
  id: string;
  name: string;
}

interface ApiErrorBody {
  statusMessage?: string;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(path, { ...init, headers });
  const data = (await res.json()) as T & ApiErrorBody;
  if (!res.ok) {
    throw new Error(String(data.statusMessage ?? `HTTP ${res.status}`));
  }
  return data;
}

export function getJson<T>(path: string): Promise<T> {
  return request<T>(path);
}

export function sendJson<T>(path: string, body: unknown, method = "POST"): Promise<T> {
  return request<T>(path, {
    method,
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
}

export async function fetchBabies(householdId: string): Promise<BabyOption[]> {
  const data = await getJson<{ babies: BabyOption[] }>(`/api/babies?householdId=${householdId}`);
  return data.babies;
}

/** 返回应选中的宝宝：已存 id 仍存在则沿用，否则回退到第一个；无宝宝返回 null。 */
export function syncCurrentBabyId(babies: BabyOption[], stored: string | null): string | null {
  if (babies.some((baby) => baby.id === stored)) return stored;
  return babies[0]?.id ?? null;
}
