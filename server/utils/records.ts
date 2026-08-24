import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { getBaby } from "./babies";
import { getHouseholdConfig, type HouseholdConfig } from "./config";
import { ensureSchema, getDb, withTransaction } from "./db";
import { caregiverBelongsToHousehold, getCaregiver } from "./households";
import { isReadOnlyLegacyRecordType, validateConfiguredRecordData } from "./record-types";
import {
  optionalIsoTime,
  optionalNonNegativeNumber,
  optionalText,
  requireIsoTime,
  requireNonNegativeNumber,
  requireText,
  throwConflict,
  throwNotFound,
} from "./validation";

export const RECORD_TYPES = ["feed", "diaper", "temperature", "special_event"] as const;
type LegacyRecordType = (typeof RECORD_TYPES)[number];
export type RecordType = string;
export type RecordStatus = "active" | "voided";
export type RecordData = Record<string, string | number>;

export interface RecordRow {
  id: string;
  householdId: string;
  babyId: string;
  caregiverId: string;
  caregiverNickname: string | null;
  type: RecordType;
  occurredAt: string;
  data: RecordData;
  status: RecordStatus;
  version: number;
  updatedAt: string;
}

export interface RecordSnapshot {
  id: string;
  recordId: string;
  version: number;
  type: RecordType;
  occurredAt: string;
  data: RecordData;
}

export interface RecordVersionRow {
  snapshot: RecordSnapshot;
  changedBy: string;
  changedByNickname: string | null;
  changedAt: string;
}

interface RecordDbRow {
  id: string;
  household_id: string;
  baby_id: string;
  caregiver_id: string;
  caregiver_nickname: string | null;
  type: string;
  occurred_at: string;
  status: string;
  version: number;
  updated_at: string;
  data_json: string;
}

interface RevisionDbRow {
  id: string;
  record_id: string;
  version: number;
  type: string;
  occurred_at: string;
  data_json: string;
  changed_by: string;
  changed_by_nickname: string | null;
  changed_at: string;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

function asRecordData(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw createError({ statusCode: 400, statusMessage: "记录内容格式无效" });
  }
  return value as Record<string, unknown>;
}

export function validateRecordType(value: unknown): RecordType {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 100) {
    throw createError({ statusCode: 400, statusMessage: "记录类型无效" });
  }
  return value.trim();
}

function isLegacyRecordType(type: string): type is LegacyRecordType {
  return RECORD_TYPES.includes(type as LegacyRecordType);
}

function normaliseKeys(
  type: LegacyRecordType,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const aliases: Record<LegacyRecordType, Record<string, string>> = {
    feed: {
      breast_min: "breastMinutes",
      bottle_ml: "bottleBreastMilkMl",
      milk_ml: "formulaMl",
      water_ml: "waterMl",
      solid_count: "solidCount",
      breastMinutes: "breastMinutes",
      bottleBreastMilkMl: "bottleBreastMilkMl",
      formulaMl: "formulaMl",
      waterMl: "waterMl",
      solidCount: "solidCount",
    },
    diaper: {
      urine_amount: "urineAmount",
      stool_amount: "stoolAmount",
      stool_shape: "stoolShape",
      stool_color: "stoolColor",
      urineAmount: "urineAmount",
      stoolAmount: "stoolAmount",
      stoolShape: "stoolShape",
      stoolColor: "stoolColor",
    },
    temperature: { celsius: "celsius" },
    special_event: { event_type: "eventType", eventType: "eventType" },
  };
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key === "note") {
      result.note = value;
      continue;
    }
    const canonical = aliases[type][key];
    if (!canonical) throw createError({ statusCode: 400, statusMessage: `未知字段：${key}` });
    result[canonical] = value;
  }
  return result;
}

function assertMlStep(value: number, step: number, label: string): number {
  const result = requireNonNegativeNumber(value, label);
  if (result % step !== 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须按 ${step} ml 步进填写` });
  }
  return result;
}

function requireLegacyMlStep(config: HouseholdConfig): number {
  if (config.mlStep === null) {
    throw createError({ statusCode: 400, statusMessage: "旧版记录类型已不可用于新家庭" });
  }
  return config.mlStep;
}

const dictionaryKindByField = {
  urineAmount: "diaper_amount",
  stoolAmount: "diaper_amount",
  stoolShape: "diaper_shape",
  stoolColor: "diaper_color",
  eventType: "special_event",
} as const;

function dictionaryItemKey(
  value: string,
  field: string,
  dictionaries: HouseholdConfig["dictionaries"] | undefined,
  preservedValues: Record<string, string[]> | undefined,
): string {
  const kind = dictionaryKindByField[field as keyof typeof dictionaryKindByField];
  if (!kind || !dictionaries) return value;
  const preserved = preservedValues?.[field] ?? [];
  const item = dictionaries[kind].find(
    (candidate) =>
      (candidate.enabled ||
        preserved.includes(candidate.itemKey) ||
        preserved.includes(candidate.label)) &&
      (candidate.itemKey === value || candidate.label === value),
  );
  if (!item) throw createError({ statusCode: 400, statusMessage: `${field}不是有效的字典项` });
  return item.itemKey;
}

function preservedDictionaryValuesFromRows(
  rows: { data_json: string }[],
): Record<string, string[]> {
  const values = new Map<string, Set<string>>();
  for (const row of rows) {
    const data = JSON.parse(row.data_json) as Record<string, unknown>;
    for (const field of Object.keys(dictionaryKindByField)) {
      const value = data[field];
      if (typeof value !== "string") continue;
      const fieldValues = values.get(field) ?? new Set<string>();
      fieldValues.add(value);
      values.set(field, fieldValues);
    }
  }
  return Object.fromEntries(
    [...values.entries()].map(([field, fieldValues]) => [field, [...fieldValues]]),
  );
}

function historicalConfiguredValuesFromRows(
  rows: { data_json: string }[],
): Record<string, Array<string | number>> {
  const values = new Map<string, Set<string | number>>();
  for (const row of rows) {
    const data = JSON.parse(row.data_json) as Record<string, unknown>;
    for (const [field, value] of Object.entries(data)) {
      if (field === "note" || (typeof value !== "string" && typeof value !== "number")) continue;
      const fieldValues = values.get(field) ?? new Set<string | number>();
      fieldValues.add(value);
      values.set(field, fieldValues);
    }
  }
  return Object.fromEntries(
    [...values.entries()].map(([field, fieldValues]) => [field, [...fieldValues]]),
  );
}

export function validateRecordData(
  type: LegacyRecordType,
  value: unknown,
  mlStep: number,
  dictionaries?: HouseholdConfig["dictionaries"],
  preservedDictionaryValues?: Record<string, string[]>,
): RecordData {
  const input = normaliseKeys(type, asRecordData(value));
  const note = requireText(input.note, "备注");
  const result: RecordData = { note };

  if (type === "feed") {
    const feedFields = [
      ["breastMinutes", "亲喂时长", false],
      ["bottleBreastMilkMl", "瓶喂母乳", true],
      ["formulaMl", "奶粉", true],
      ["waterMl", "喝水", true],
      ["solidCount", "辅食次数", false],
    ] as const;
    for (const [key, label, isMl] of feedFields) {
      const number = optionalNonNegativeNumber(input[key], label);
      if (number !== undefined) result[key] = isMl ? assertMlStep(number, mlStep, label) : number;
    }
  }

  if (type === "diaper") {
    const diaperFields = [
      ["urineAmount", "小便量"],
      ["stoolAmount", "大便量"],
      ["stoolShape", "大便形状"],
      ["stoolColor", "大便颜色"],
    ] as const;
    for (const [key, label] of diaperFields) {
      const text = optionalText(input[key], label);
      if (text) result[key] = dictionaryItemKey(text, key, dictionaries, preservedDictionaryValues);
    }
  }

  if (type === "temperature") {
    const celsius = requireNonNegativeNumber(input.celsius, "体温");
    if (celsius < 30 || celsius > 45) {
      throw createError({ statusCode: 400, statusMessage: "体温应在 30 至 45°C 之间" });
    }
    result.celsius = celsius;
  }

  if (type === "special_event") {
    result.eventType = dictionaryItemKey(
      requireText(input.eventType, "特殊事件类型"),
      "eventType",
      dictionaries,
      preservedDictionaryValues,
    );
  }

  if (Object.keys(result).filter((key) => key !== "note").length === 0) {
    throw createError({ statusCode: 400, statusMessage: "至少填写一个记录字段" });
  }
  return result;
}

function toRecord(row: RecordDbRow): RecordRow {
  return {
    id: row.id,
    householdId: row.household_id,
    babyId: row.baby_id,
    caregiverId: row.caregiver_id,
    caregiverNickname: row.caregiver_nickname,
    type: row.type as RecordType,
    occurredAt: row.occurred_at,
    data: JSON.parse(row.data_json) as RecordData,
    status: row.status as RecordStatus,
    version: row.version,
    updatedAt: row.updated_at,
  };
}

const CURRENT_RECORD_SELECT = `
  SELECT r.id, r.household_id, r.baby_id, r.caregiver_id,
         c.nickname AS caregiver_nickname, r.type, r.occurred_at, r.status,
         r.version, r.updated_at, rv.data_json
  FROM record r
  JOIN record_revision rv ON rv.record_id = r.id AND rv.version = r.version
  LEFT JOIN caregiver c ON c.id = r.caregiver_id
`;

export async function getRecordById(id: string, householdId?: string): Promise<RecordRow | null> {
  await ensureSchema();
  const where = householdId === undefined ? "r.id = ?" : "r.id = ? AND r.household_id = ?";
  const params = householdId === undefined ? [id] : [id, householdId];
  const rows = (await getDb()
    .prepare(`${CURRENT_RECORD_SELECT} WHERE ${where}`)
    .bind(...params)
    .all()) as unknown as RecordDbRow[];
  return rows.length > 0 ? toRecord(rows[0]) : null;
}

export interface CreateRecordInput {
  householdId: string;
  babyId: string;
  caregiverId: string;
  type: RecordType;
  occurredAt?: string;
  data: unknown;
}

export async function createRecord(input: CreateRecordInput): Promise<RecordRow> {
  await ensureSchema();
  const baby = await getBaby(input.babyId);
  if (baby.household_id !== input.householdId) throwNotFound("宝宝不存在");
  const caregiver = await getCaregiver(input.caregiverId);
  if (caregiver.household_id !== input.householdId) throwNotFound("照护者不存在");
  const config = await getHouseholdConfig(input.householdId);
  const occurredAt = input.occurredAt
    ? requireIsoTime(input.occurredAt, "发生时间")
    : new Date().toISOString();
  const configuredData = await validateConfiguredRecordData({
    householdId: input.householdId,
    typeKey: input.type,
    value: input.data,
    mode: "create",
  });
  if (configuredData === null) {
    if (isReadOnlyLegacyRecordType(input.type)) {
      throw createError({ statusCode: 400, statusMessage: "旧版记录类型只用于查看历史" });
    }
    if (!isLegacyRecordType(input.type)) {
      throw createError({ statusCode: 400, statusMessage: "记录类型无效" });
    }
  }
  const data =
    configuredData ??
    validateRecordData(
      input.type as LegacyRecordType,
      input.data,
      requireLegacyMlStep(config),
      config.dictionaries,
    );
  const now = new Date().toISOString();
  const id = randomUUID();

  await withTransaction(async (db) => {
    await db.sql`
      INSERT INTO record
        (id, household_id, baby_id, caregiver_id, type, occurred_at, status, version, created_at, updated_at)
      VALUES (${id}, ${input.householdId}, ${input.babyId}, ${input.caregiverId}, ${input.type}, ${occurredAt}, 'active', 1, ${now}, ${now})
    `;
    await db.sql`
      INSERT INTO record_revision
        (id, record_id, version, type, occurred_at, data_json, changed_by, changed_at)
      VALUES (${randomUUID()}, ${id}, 1, ${input.type}, ${occurredAt}, ${JSON.stringify(data)}, ${input.caregiverId}, ${now})
    `;
  });
  const record = await getRecordById(id, input.householdId);
  if (!record) throw new Error("记录创建后无法读取");
  return record;
}

export interface ListRecordsInput {
  householdId: string;
  babyId: string;
  from?: string;
  to?: string;
  type?: RecordType;
  includeVoided?: boolean;
}

export async function listRecords(input: ListRecordsInput): Promise<RecordRow[]> {
  await ensureSchema();
  const where = ["r.household_id = ?", "r.baby_id = ?"];
  const params: (string | number)[] = [input.householdId, input.babyId];
  if (!input.includeVoided) where.push("r.status = 'active'");
  if (input.from) {
    where.push("r.occurred_at >= ?");
    params.push(input.from);
  }
  if (input.to) {
    where.push("r.occurred_at <= ?");
    params.push(input.to);
  }
  if (input.type) {
    where.push("r.type = ?");
    params.push(input.type);
  }
  const rows = (await getDb()
    .prepare(
      `${CURRENT_RECORD_SELECT} WHERE ${where.join(" AND ")} ORDER BY r.occurred_at DESC, r.id DESC`,
    )
    .bind(...params)
    .all()) as unknown as RecordDbRow[];
  return rows.map(toRecord);
}

export interface UpdateRecordInput {
  id: string;
  householdId: string;
  changedBy: string;
  expectedVersion: number;
  occurredAt?: string;
  data: unknown;
}

export async function updateRecord(input: UpdateRecordInput): Promise<RecordRow> {
  await ensureSchema();
  if (!(await caregiverBelongsToHousehold(input.changedBy, input.householdId))) {
    throwNotFound("照护者不存在");
  }
  const current = await getRecordById(input.id, input.householdId);
  if (!current) throwNotFound("记录不存在");
  if (current.version !== input.expectedVersion) {
    throwConflict("记录已被其他照护者修改，请重新加载", { current });
  }
  if (current.status === "voided") {
    throwConflict("作废记录必须先恢复有效状态");
  }
  const config = await getHouseholdConfig(input.householdId);
  const occurredAt = input.occurredAt
    ? requireIsoTime(input.occurredAt, "发生时间")
    : current.occurredAt;
  const revisionRows = rowsOf<{ data_json: string }>(
    await getDb().sql`
      SELECT data_json
      FROM record_revision
      WHERE record_id = ${input.id}
      ORDER BY version ASC
    `,
  );
  const preservedDictionaryValues = preservedDictionaryValuesFromRows(revisionRows);
  const historicalValues = historicalConfiguredValuesFromRows(revisionRows);
  const configuredData = await validateConfiguredRecordData({
    householdId: input.householdId,
    typeKey: current.type,
    value: input.data,
    mode: "edit",
    currentData: current.data,
    historicalValues,
  });
  if (configuredData === null && !isLegacyRecordType(current.type)) {
    throw createError({ statusCode: 400, statusMessage: "记录类型无效" });
  }
  const data =
    configuredData ??
    validateRecordData(
      current.type as LegacyRecordType,
      input.data,
      requireLegacyMlStep(config),
      config.dictionaries,
      preservedDictionaryValues,
    );
  const now = new Date().toISOString();
  const nextVersion = current.version + 1;

  await withTransaction(async (db) => {
    const latest = rowsOf<{ version: number; status: string }>(
      await db.sql`
      SELECT version, status FROM record
      WHERE id = ${input.id} AND household_id = ${input.householdId} LIMIT 1
    `,
    )[0];
    if (!latest) throwNotFound("记录不存在");
    if (latest.version !== input.expectedVersion) {
      throwConflict("记录已被其他照护者修改，请重新加载");
    }
    if (latest.status === "voided") throwConflict("作废记录必须先恢复有效状态");
    await db.sql`
      INSERT INTO record_revision
        (id, record_id, version, type, occurred_at, data_json, changed_by, changed_at)
      VALUES (${randomUUID()}, ${input.id}, ${nextVersion}, ${current.type}, ${occurredAt}, ${JSON.stringify(data)}, ${input.changedBy}, ${now})
    `;
    await db.sql`
      UPDATE record SET occurred_at = ${occurredAt}, version = ${nextVersion}, updated_at = ${now}
      WHERE id = ${input.id} AND household_id = ${input.householdId}
    `;
  });
  const updated = await getRecordById(input.id, input.householdId);
  if (!updated) throw new Error("记录更新后无法读取");
  return updated;
}

export async function toggleRecordStatus(input: {
  id: string;
  householdId: string;
  status: RecordStatus;
  expectedVersion?: number;
}): Promise<RecordRow> {
  await ensureSchema();
  const current = await getRecordById(input.id, input.householdId);
  if (!current) throwNotFound("记录不存在");
  if (input.expectedVersion !== undefined && current.version !== input.expectedVersion) {
    throwConflict("记录已被其他照护者修改，请重新加载", { current });
  }
  if (current.status === input.status) return current;
  await withTransaction(async (db) => {
    const result = rowsOf<{ version: number; status: string }>(
      await db.sql`
      SELECT version, status FROM record
      WHERE id = ${input.id} AND household_id = ${input.householdId} LIMIT 1
    `,
    )[0];
    if (!result) throwNotFound("记录不存在");
    if (input.expectedVersion !== undefined && result.version !== input.expectedVersion) {
      throwConflict("记录已被其他照护者修改，请重新加载");
    }
    await db.sql`
      UPDATE record SET status = ${input.status}, updated_at = ${new Date().toISOString()}
      WHERE id = ${input.id} AND household_id = ${input.householdId}
    `;
  });
  const updated = await getRecordById(input.id, input.householdId);
  if (!updated) throw new Error("记录状态更新后无法读取");
  return updated;
}

export async function getRecordVersions(
  id: string,
  householdId: string,
): Promise<RecordVersionRow[]> {
  await ensureSchema();
  if (!(await getRecordById(id, householdId))) throwNotFound("记录不存在");
  const rows = rowsOf<RevisionDbRow>(
    await getDb().sql`
    SELECT v.id, v.record_id, v.version, v.type, v.occurred_at, v.data_json,
           v.changed_by, c.nickname AS changed_by_nickname, v.changed_at
    FROM record_revision v
    LEFT JOIN caregiver c ON c.id = v.changed_by
    JOIN record r ON r.id = v.record_id
    WHERE v.record_id = ${id} AND r.household_id = ${householdId}
    ORDER BY v.version DESC
  `,
  );
  return rows.map((row) => ({
    snapshot: {
      id: row.id,
      recordId: row.record_id,
      version: row.version,
      type: row.type as RecordType,
      occurredAt: row.occurred_at,
      data: JSON.parse(row.data_json) as RecordData,
    },
    changedBy: row.changed_by,
    changedByNickname: row.changed_by_nickname,
    changedAt: row.changed_at,
  }));
}

export function parseRecordQueryTime(value: unknown, label: string): string | undefined {
  return optionalIsoTime(value, label);
}
