import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { getBaby } from "./babies";
import { getHouseholdConfig, type HouseholdConfig } from "./config";
import { ensureSchema, getDb, withTransaction } from "./db";
import { caregiverBelongsToHousehold, getCaregiver } from "./households";
import {
  getRecordType,
  isReadOnlyLegacyRecordType,
  type RecordTypeDefinition,
  validateConfiguredRecordData,
} from "./record-types";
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
  recordTime: string;
  remark: string | null;
  fieldValues: RecordData;
  recordTypeSnapshot: RecordTypeDefinition;
  currentVersion: number;
  // Compatibility aliases are kept only while the legacy UI is being retired.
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
  recordTime: string;
  remark: string | null;
  fieldValues: RecordData;
  recordTypeSnapshot: RecordTypeDefinition;
  // Compatibility aliases for the existing revision panel.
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
  type_key: string;
  record_time: string;
  remark: string | null;
  field_values_json: string;
  record_type_snapshot_json: string;
  status: string;
  current_version: number;
  updated_at: string;
}

interface RevisionDbRow {
  id: string;
  record_id: string;
  version: number;
  record_time: string;
  remark: string | null;
  field_values_json: string;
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
  const fieldValues = JSON.parse(row.field_values_json) as RecordData;
  const recordTypeSnapshot = JSON.parse(row.record_type_snapshot_json) as RecordTypeDefinition;
  return {
    id: row.id,
    householdId: row.household_id,
    babyId: row.baby_id,
    caregiverId: row.caregiver_id,
    caregiverNickname: row.caregiver_nickname,
    type: row.type_key as RecordType,
    recordTime: row.record_time,
    remark: row.remark,
    fieldValues,
    recordTypeSnapshot,
    occurredAt: row.record_time,
    data: { ...fieldValues, ...(row.remark === null ? {} : { note: row.remark }) },
    status: row.status as RecordStatus,
    currentVersion: row.current_version,
    version: row.current_version,
    updatedAt: row.updated_at,
  };
}

const CURRENT_RECORD_SELECT = `
  SELECT r.id, r.household_id, r.baby_id, r.caregiver_id,
         c.nickname AS caregiver_nickname, r.type_key, r.record_time, r.remark,
         r.field_values_json, r.record_type_snapshot_json, r.status,
         r.current_version, r.updated_at
  FROM record r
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

function cloneRecordTypeSnapshot(definition: RecordTypeDefinition): RecordTypeDefinition {
  return JSON.parse(JSON.stringify(definition)) as RecordTypeDefinition;
}

function legacyRecordTypeSnapshot(typeKey: string): RecordTypeDefinition {
  return {
    id: `legacy-${typeKey}`,
    typeKey,
    name: typeKey,
    icon: "history",
    sortOrder: 0,
    enabled: false,
    fields: [],
  };
}

function fieldValuesAndRemark(normalized: Record<string, string | number>): {
  fieldValues: RecordData;
  remark: string | null;
} {
  const fieldValues = { ...normalized };
  const remarkValue = fieldValues.remark;
  delete fieldValues.remark;
  const noteValue = fieldValues.note;
  delete fieldValues.note;
  const remark =
    typeof remarkValue === "string"
      ? remarkValue
      : typeof noteValue === "string"
        ? noteValue
        : null;
  return { fieldValues, remark };
}

function inputFieldValues(input: { fieldValues?: unknown; data?: unknown }): unknown {
  return input.fieldValues ?? input.data;
}

export interface CreateRecordInput {
  householdId: string;
  babyId: string;
  caregiverId: string;
  type: RecordType;
  recordTime?: string;
  remark?: unknown;
  fieldValues?: unknown;
  // Compatibility aliases are accepted only during the legacy UI transition.
  occurredAt?: string;
  data?: unknown;
}

export async function createRecord(input: CreateRecordInput): Promise<RecordRow> {
  await ensureSchema();
  const baby = await getBaby(input.babyId);
  if (baby.household_id !== input.householdId) throwNotFound("宝宝不存在");
  const caregiver = await getCaregiver(input.caregiverId);
  if (caregiver.household_id !== input.householdId) throwNotFound("照护者不存在");
  const config = await getHouseholdConfig(input.householdId);
  const definition = await getRecordType(input.householdId, input.type);
  const recordTimeInput = input.recordTime ?? input.occurredAt;
  const recordTime =
    recordTimeInput === undefined
      ? isLegacyRecordType(input.type)
        ? new Date().toISOString()
        : requireIsoTime(recordTimeInput, "记录时间")
      : requireIsoTime(recordTimeInput, "记录时间");
  const remark = optionalText(input.remark, "备注");
  const fieldValuesInput = inputFieldValues(input);
  const configuredData = await validateConfiguredRecordData({
    householdId: input.householdId,
    typeKey: input.type,
    value: {
      ...asRecordData(fieldValuesInput),
      ...(remark === undefined ? {} : { remark }),
    },
    mode: "create",
    definition: definition ?? undefined,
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
      fieldValuesInput,
      requireLegacyMlStep(config),
      config.dictionaries,
    );
  const normalized = configuredData ?? data;
  const normalizedWithLegacyRemark =
    configuredData === null && typeof data.note === "string"
      ? { ...data, remark: data.note }
      : normalized;
  const { fieldValues, remark: normalizedRemark } = fieldValuesAndRemark(
    normalizedWithLegacyRemark,
  );
  const recordTypeSnapshot = cloneRecordTypeSnapshot(
    definition ?? legacyRecordTypeSnapshot(input.type),
  );
  const now = new Date().toISOString();
  const id = randomUUID();

  await withTransaction(async (db) => {
    await db.sql`
      INSERT INTO record
        (id, household_id, baby_id, caregiver_id, type_key, record_time, remark,
         field_values_json, record_type_snapshot_json, status, current_version, created_at, updated_at)
      VALUES (
        ${id}, ${input.householdId}, ${input.babyId}, ${input.caregiverId}, ${input.type},
        ${recordTime}, ${normalizedRemark}, ${JSON.stringify(fieldValues)},
        ${JSON.stringify(recordTypeSnapshot)}, 'active', 1, ${now}, ${now}
      )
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
    where.push("r.record_time >= ?");
    params.push(input.from);
  }
  if (input.to) {
    where.push("r.record_time <= ?");
    params.push(input.to);
  }
  if (input.type) {
    where.push("r.type_key = ?");
    params.push(input.type);
  }
  const rows = (await getDb()
    .prepare(
      `${CURRENT_RECORD_SELECT} WHERE ${where.join(" AND ")} ORDER BY r.record_time DESC, r.id DESC`,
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
  recordTime?: string;
  remark?: unknown;
  fieldValues?: unknown;
  // Compatibility aliases.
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
  if (current.currentVersion !== input.expectedVersion) {
    throwConflict("记录已被其他照护者修改，请重新加载", { current });
  }
  if (current.status === "voided") {
    throwConflict("作废记录必须先恢复有效状态");
  }
  const config = await getHouseholdConfig(input.householdId);
  const recordTime = input.recordTime ?? input.occurredAt;
  const nextRecordTime =
    recordTime === undefined ? current.recordTime : requireIsoTime(recordTime, "记录时间");
  const nextRemark =
    input.remark === undefined ? current.remark : (optionalText(input.remark, "备注") ?? null);
  const fieldValuesInput = input.fieldValues ?? input.data;
  const configuredData = await validateConfiguredRecordData({
    householdId: input.householdId,
    typeKey: current.type,
    value: {
      ...asRecordData(fieldValuesInput),
      ...(nextRemark === null ? {} : { remark: nextRemark }),
    },
    mode: "edit",
    definition: current.recordTypeSnapshot,
    currentData: current.fieldValues,
  });
  if (configuredData === null && !isLegacyRecordType(current.type)) {
    throw createError({ statusCode: 400, statusMessage: "记录类型无效" });
  }
  const data =
    configuredData ??
    validateRecordData(
      current.type as LegacyRecordType,
      fieldValuesInput,
      requireLegacyMlStep(config),
      config.dictionaries,
    );
  const normalizedWithLegacyRemark =
    configuredData === null && typeof data.note === "string"
      ? { ...data, remark: data.note }
      : data;
  const { fieldValues, remark: validatedRemark } = fieldValuesAndRemark(normalizedWithLegacyRemark);
  const now = new Date().toISOString();
  const nextVersion = current.currentVersion + 1;

  await withTransaction(async (db) => {
    const latest = rowsOf<{ current_version: number; status: string }>(
      await db.sql`
      SELECT current_version, status FROM record
      WHERE id = ${input.id} AND household_id = ${input.householdId} LIMIT 1
    `,
    )[0];
    if (!latest) throwNotFound("记录不存在");
    if (latest.current_version !== input.expectedVersion) {
      throwConflict("记录已被其他照护者修改，请重新加载");
    }
    if (latest.status === "voided") throwConflict("作废记录必须先恢复有效状态");
    await db.sql`
      INSERT INTO record_revision
        (id, record_id, version, record_time, remark, field_values_json, changed_by, changed_at)
      VALUES (
        ${randomUUID()}, ${input.id}, ${current.currentVersion}, ${current.recordTime},
        ${current.remark}, ${JSON.stringify(current.fieldValues)}, ${input.changedBy}, ${now}
      )
    `;
    await db.sql`
      UPDATE record
      SET record_time = ${nextRecordTime}, remark = ${validatedRemark},
          field_values_json = ${JSON.stringify(fieldValues)},
          current_version = ${nextVersion}, updated_at = ${now}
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
  if (input.expectedVersion !== undefined && current.currentVersion !== input.expectedVersion) {
    throwConflict("记录已被其他照护者修改，请重新加载", { current });
  }
  if (current.status === input.status) return current;
  await withTransaction(async (db) => {
    const result = rowsOf<{ current_version: number; status: string }>(
      await db.sql`
      SELECT current_version, status FROM record
      WHERE id = ${input.id} AND household_id = ${input.householdId} LIMIT 1
    `,
    )[0];
    if (!result) throwNotFound("记录不存在");
    if (input.expectedVersion !== undefined && result.current_version !== input.expectedVersion) {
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
  const current = await getRecordById(id, householdId);
  if (!current) throwNotFound("记录不存在");
  const rows = rowsOf<RevisionDbRow>(
    await getDb().sql`
    SELECT v.id, v.record_id, v.version, v.record_time, v.remark, v.field_values_json,
           v.changed_by, c.nickname AS changed_by_nickname, v.changed_at
    FROM record_revision v
    LEFT JOIN caregiver c ON c.id = v.changed_by
    JOIN record r ON r.id = v.record_id
    WHERE v.record_id = ${id} AND r.household_id = ${householdId}
    ORDER BY v.version DESC
  `,
  );
  const currentVersion: RecordVersionRow = {
    snapshot: {
      id: `${current.id}-version-${current.currentVersion}`,
      recordId: current.id,
      version: current.currentVersion,
      type: current.type,
      recordTime: current.recordTime,
      remark: current.remark,
      fieldValues: current.fieldValues,
      recordTypeSnapshot: current.recordTypeSnapshot,
      occurredAt: current.recordTime,
      data: {
        ...current.fieldValues,
        ...(current.remark === null ? {} : { note: current.remark }),
      },
    },
    changedBy: current.caregiverId,
    changedByNickname: current.caregiverNickname,
    changedAt: current.updatedAt,
  };
  return [
    currentVersion,
    ...rows.map((row) => ({
      snapshot: {
        id: row.id,
        recordId: row.record_id,
        version: row.version,
        type: current.type,
        recordTime: row.record_time,
        remark: row.remark,
        fieldValues: JSON.parse(row.field_values_json) as RecordData,
        recordTypeSnapshot: current.recordTypeSnapshot,
        occurredAt: row.record_time,
        data: {
          ...(JSON.parse(row.field_values_json) as RecordData),
          ...(row.remark === null ? {} : { note: row.remark }),
        },
      },
      changedBy: row.changed_by,
      changedByNickname: row.changed_by_nickname,
      changedAt: row.changed_at,
    })),
  ];
}

export function parseRecordQueryTime(value: unknown, label: string): string | undefined {
  return optionalIsoTime(value, label);
}
