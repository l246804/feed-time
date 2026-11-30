import type {
  Baby,
  HouseholdConfig,
  RecordData,
  RecordItem,
  RecordStatus,
  RecordType,
  RecordTypeDefinition,
  RecordVersion,
  Session,
} from "./types/app";

export class ApiError extends Error {
  readonly status: number;
  readonly data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

interface ApiErrorBody {
  statusMessage?: string;
  message?: string;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const session = typeof window === "undefined" ? null : loadSession();
  if (session?.sessionToken) {
    headers.set("authorization", `Bearer ${session.sessionToken}`);
  }
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(path, { ...init, headers });
  const text = await response.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const error = data as ApiErrorBody | undefined;
    throw new ApiError(
      error?.statusMessage ?? error?.message ?? `请求失败（${response.status}）`,
      response.status,
      data,
    );
  }
  return data as T;
}

function query(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const result = search.toString();
  return result ? `?${result}` : "";
}

export function getJson<T>(path: string): Promise<T> {
  return request<T>(path);
}

export function sendJson<T>(path: string, body: unknown, method = "POST"): Promise<T> {
  return request<T>(path, {
    method,
    body: JSON.stringify(body),
  });
}

export async function createHousehold(
  name: string,
  nickname: string,
): Promise<{
  household: { id: string; name: string; inviteCode: string };
  caregiver: { id: string; nickname: string };
  sessionToken: string;
}> {
  return sendJson("/api/households", { name, nickname });
}

export async function joinHousehold(
  code: string,
  nickname: string,
): Promise<{
  household: { id: string; name: string };
  caregiver: { id: string; nickname: string };
  sessionToken: string;
}> {
  return sendJson("/api/households/join", { code, nickname });
}

export async function fetchBabies(householdId: string): Promise<Baby[]> {
  const data = await getJson<{ babies: Baby[] }>(`/api/babies${query({ householdId })}`);
  return data.babies;
}

export async function createBaby(householdId: string, name: string): Promise<Baby> {
  const data = await sendJson<{ baby: Baby }>("/api/babies", { householdId, name });
  return data.baby;
}

export async function deleteBaby(householdId: string, babyId: string): Promise<void> {
  await request(`/api/babies/${babyId}${query({ householdId })}`, { method: "DELETE" });
}

export async function fetchConfig(householdId: string): Promise<HouseholdConfig> {
  const data = await getJson<{ config: HouseholdConfig }>(`/api/config${query({ householdId })}`);
  return data.config;
}

export async function fetchRecordTypes(householdId: string): Promise<RecordTypeDefinition[]> {
  const data = await getJson<{ recordTypes: RecordTypeDefinition[] }>(
    `/api/record-types${query({ householdId })}`,
  );
  return data.recordTypes;
}

export async function createRecordType(
  householdId: string,
  input: {
    name: string;
    icon?: string;
    fields: Array<{
      name: string;
      kind: "number" | "text" | "dictionary";
      required?: boolean;
      unit?: string;
      step?: number;
      defaultValue?: number;
      options?: Array<
        | string
        | {
            optionKey?: string;
            label: string;
            enabled?: boolean;
            isDefault?: boolean;
          }
      >;
    }>;
  },
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>("/api/record-types", {
    householdId,
    ...input,
  });
  return data.recordType;
}

export async function updateRecordType(
  householdId: string,
  id: string,
  input: { name?: string; icon?: string; enabled?: boolean; sortOrder?: number },
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-types/${id}`,
    { householdId, ...input },
    "PATCH",
  );
  return data.recordType;
}

export async function moveRecordType(
  householdId: string,
  id: string,
  direction: "up" | "down",
): Promise<RecordTypeDefinition[]> {
  const data = await sendJson<{ recordTypes: RecordTypeDefinition[] }>(
    `/api/record-types/${id}/move`,
    { householdId, direction },
  );
  return data.recordTypes;
}

export async function deleteRecordType(
  householdId: string,
  id: string,
): Promise<RecordTypeDefinition[]> {
  const data = await sendJson<{ recordTypes: RecordTypeDefinition[] }>(
    `/api/record-types/${id}`,
    { householdId },
    "DELETE",
  );
  return data.recordTypes;
}

export async function updateRecordField(
  householdId: string,
  id: string,
  input: {
    enabled?: boolean;
    name?: string;
    kind?: "number" | "text" | "dictionary";
    required?: boolean;
    unit?: string;
    step?: number;
    defaultValue?: number | null;
    options?: Array<
      | string
      | {
          optionKey?: string;
          label: string;
          enabled?: boolean;
          isDefault?: boolean;
        }
    >;
  },
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-fields/${id}`,
    { householdId, ...input },
    "PATCH",
  );
  return data.recordType;
}

export async function createRecordField(
  householdId: string,
  input: {
    recordTypeId: string;
    name: string;
    kind: "number" | "text" | "dictionary";
    required?: boolean;
    unit?: string;
    step?: number;
    defaultValue?: number;
    options?: Array<
      | string
      | {
          optionKey?: string;
          label: string;
          enabled?: boolean;
          isDefault?: boolean;
        }
    >;
  },
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>("/api/record-fields", {
    householdId,
    ...input,
  });
  return data.recordType;
}

export async function moveRecordField(
  householdId: string,
  id: string,
  direction: "up" | "down",
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-fields/${id}/move`,
    { householdId, direction },
  );
  return data.recordType;
}

export async function deleteRecordField(
  householdId: string,
  id: string,
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-fields/${id}`,
    { householdId },
    "DELETE",
  );
  return data.recordType;
}

export async function updateRecordFieldOption(
  householdId: string,
  id: string,
  input: {
    enabled?: boolean;
    optionKey?: string;
    label?: string;
    isDefault?: boolean;
  },
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-field-options/${id}`,
    { householdId, ...input },
    "PATCH",
  );
  return data.recordType;
}

export async function createRecordFieldOption(
  householdId: string,
  input: {
    recordFieldId: string;
    optionKey?: string;
    label: string;
    enabled?: boolean;
    isDefault?: boolean;
  },
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>("/api/record-field-options", {
    householdId,
    ...input,
  });
  return data.recordType;
}

export async function moveRecordFieldOption(
  householdId: string,
  id: string,
  direction: "up" | "down",
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-field-options/${id}/move`,
    { householdId, direction },
  );
  return data.recordType;
}

export async function deleteRecordFieldOption(
  householdId: string,
  id: string,
): Promise<RecordTypeDefinition> {
  const data = await sendJson<{ recordType: RecordTypeDefinition }>(
    `/api/record-field-options/${id}`,
    { householdId },
    "DELETE",
  );
  return data.recordType;
}

export async function updateConfig(
  householdId: string,
  input: { groupWindowMinutes?: number },
): Promise<HouseholdConfig> {
  const data = await sendJson<{ config: HouseholdConfig }>(
    "/api/config",
    { householdId, ...input },
    "PUT",
  );
  return data.config;
}

export interface RecordCursor {
  recordTime: string;
  id: string;
}

export interface RecordPage {
  records: RecordItem[];
  hasMore: boolean;
}

export async function fetchRecords(input: {
  householdId: string;
  babyId: string;
  includeVoided: boolean;
  olderThan?: RecordCursor;
}): Promise<RecordPage> {
  const data = await getJson<RecordPage>(
    `/api/records${query({
      householdId: input.householdId,
      babyId: input.babyId,
      includeVoided: input.includeVoided,
      beforeTime: input.olderThan?.recordTime,
      beforeId: input.olderThan?.id,
    })}`,
  );
  return { records: data.records, hasMore: data.hasMore };
}

export async function fetchRecord(id: string, householdId: string): Promise<RecordItem> {
  const data = await getJson<{ record: RecordItem }>(`/api/records/${id}${query({ householdId })}`);
  return data.record;
}

export async function createRecord(input: {
  householdId: string;
  babyId: string;
  type: RecordType;
  recordTime: string;
  remark?: string;
  fieldValues: RecordData;
}): Promise<RecordItem> {
  const data = await sendJson<{ record: RecordItem }>("/api/records", input);
  return data.record;
}

export async function updateRecord(input: {
  id: string;
  householdId: string;
  expectedVersion: number;
  recordTime?: string;
  remark?: string | null;
  fieldValues: RecordData;
}): Promise<RecordItem> {
  const data = await sendJson<{ record: RecordItem }>(`/api/records/${input.id}`, input, "PATCH");
  return data.record;
}

export async function fetchRecordVersions(
  id: string,
  householdId: string,
): Promise<RecordVersion[]> {
  const data = await getJson<{ versions: RecordVersion[] }>(
    `/api/records/${id}/versions${query({ householdId })}`,
  );
  return data.versions;
}

export async function setRecordStatus(input: {
  id: string;
  householdId: string;
  status: RecordStatus;
  expectedVersion: number;
}): Promise<RecordItem> {
  const data = await sendJson<{ record: RecordItem }>(`/api/records/${input.id}/void`, input);
  return data.record;
}

export function saveSession(session: Session): void {
  window.localStorage.setItem("feedtime.session", JSON.stringify(session));
}

export function loadSession(): Session | null {
  const value = window.localStorage.getItem("feedtime.session");
  if (!value) return null;
  try {
    const session: unknown = JSON.parse(value);
    if (!isSession(session)) {
      window.localStorage.removeItem("feedtime.session");
      return null;
    }
    return session;
  } catch {
    window.localStorage.removeItem("feedtime.session");
    return null;
  }
}

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  const session = value as Record<string, unknown>;
  return [
    "householdId",
    "householdName",
    "inviteCode",
    "caregiverId",
    "caregiverNickname",
    "sessionToken",
  ].every((key) => typeof session[key] === "string" && session[key] !== "");
}

export function clearSession(): void {
  window.localStorage.removeItem("feedtime.session");
  window.localStorage.removeItem("feedtime.baby");
}

export function loadBabyId(): string | null {
  return window.localStorage.getItem("feedtime.baby");
}

export function saveBabyId(id: string): void {
  window.localStorage.setItem("feedtime.baby", id);
}
