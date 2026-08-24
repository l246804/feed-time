import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { getBaby } from "./babies";
import { ensureSchema, getDb, withTransaction } from "./db";
import { caregiverBelongsToHousehold, getCaregiver } from "./households";
import {
  getRecordType,
  type RecordTypeDefinition,
  validateConfiguredRecordData,
} from "./record-types";
import {
  optionalIsoTime,
  optionalText,
  requireIsoTime,
  throwConflict,
  throwNotFound,
} from "./validation";

export type RecordType = string;
export type RecordStatus = "active" | "voided";
export type RecordData = Record<string, string | number>;

export interface RecordRow {
  id: string;
  householdId: string;
  babyId: string;
  caregiverId: string;
  caregiverNickname: string | null;
  updatedBy: string;
  updatedByNickname: string | null;
  type: RecordType;
  recordTime: string;
  remark: string | null;
  fieldValues: RecordData;
  recordTypeSnapshot: RecordTypeDefinition;
  status: RecordStatus;
  currentVersion: number;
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
  updated_by: string;
  updated_by_nickname: string | null;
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
    throw createError({ statusCode: 400, statusMessage: "记录字段格式无效" });
  }
  return value as Record<string, unknown>;
}

export function validateRecordType(value: unknown): RecordType {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > 100) {
    throw createError({ statusCode: 400, statusMessage: "记录类型无效" });
  }
  return value.trim();
}

function cloneRecordTypeSnapshot(definition: RecordTypeDefinition): RecordTypeDefinition {
  return JSON.parse(JSON.stringify(definition)) as RecordTypeDefinition;
}

function toRecord(row: RecordDbRow): RecordRow {
  return {
    id: row.id,
    householdId: row.household_id,
    babyId: row.baby_id,
    caregiverId: row.caregiver_id,
    caregiverNickname: row.caregiver_nickname,
    updatedBy: row.updated_by,
    updatedByNickname: row.updated_by_nickname,
    type: row.type_key,
    recordTime: row.record_time,
    remark: row.remark,
    fieldValues: JSON.parse(row.field_values_json) as RecordData,
    recordTypeSnapshot: JSON.parse(row.record_type_snapshot_json) as RecordTypeDefinition,
    status: row.status as RecordStatus,
    currentVersion: row.current_version,
    updatedAt: row.updated_at,
  };
}

const CURRENT_RECORD_SELECT = `
  SELECT r.id, r.household_id, r.baby_id, r.caregiver_id,
         c.nickname AS caregiver_nickname, r.updated_by,
         u.nickname AS updated_by_nickname, r.type_key, r.record_time, r.remark,
         r.field_values_json, r.record_type_snapshot_json, r.status,
         r.current_version, r.updated_at
  FROM record r
  LEFT JOIN caregiver c ON c.id = r.caregiver_id
  LEFT JOIN caregiver u ON u.id = r.updated_by
`;

export async function getRecordById(id: string, householdId?: string): Promise<RecordRow | null> {
  await ensureSchema();
  const where = householdId === undefined ? "r.id = ?" : "r.id = ? AND r.household_id = ?";
  const params = householdId === undefined ? [id] : [id, householdId];
  const rows = (await getDb()
    .prepare(`${CURRENT_RECORD_SELECT} WHERE ${where}`)
    .bind(...params)
    .all()) as unknown as RecordDbRow[];
  return rows[0] ? toRecord(rows[0]) : null;
}

function normalizeValidatedData(value: Record<string, string | number>): {
  fieldValues: RecordData;
  remark: string | null;
} {
  const fieldValues = { ...value };
  const remark = typeof fieldValues.remark === "string" ? fieldValues.remark : null;
  delete fieldValues.remark;
  return { fieldValues, remark };
}

function recordValidationValue(fieldValues: unknown, remark: string | null | undefined): unknown {
  const values = asRecordData(fieldValues);
  if (Object.prototype.hasOwnProperty.call(values, "remark")) {
    throw createError({ statusCode: 400, statusMessage: "备注必须通过 remark 字段传入" });
  }
  return {
    ...values,
    ...(remark === undefined ? {} : { remark }),
  };
}

export interface CreateRecordInput {
  householdId: string;
  babyId: string;
  caregiverId: string;
  type: RecordType;
  recordTime: string;
  remark?: unknown;
  fieldValues: unknown;
}

export async function createRecord(input: CreateRecordInput): Promise<RecordRow> {
  await ensureSchema();
  const baby = await getBaby(input.babyId);
  if (baby.household_id !== input.householdId) throwNotFound("宝宝不存在");
  const caregiver = await getCaregiver(input.caregiverId);
  if (caregiver.household_id !== input.householdId) throwNotFound("照护者不存在");
  const type = validateRecordType(input.type);
  const definition = await getRecordType(input.householdId, type);
  if (!definition) throw createError({ statusCode: 400, statusMessage: "记录类型不存在" });
  const recordTime = requireIsoTime(input.recordTime, "记录时间");
  const remark = optionalText(input.remark, "备注");
  const validated = await validateConfiguredRecordData({
    householdId: input.householdId,
    typeKey: type,
    value: recordValidationValue(input.fieldValues, remark),
    mode: "create",
    definition,
  });
  if (validated === null) throw createError({ statusCode: 400, statusMessage: "记录类型不存在" });
  const normalized = normalizeValidatedData(validated);
  const snapshot = cloneRecordTypeSnapshot(definition);
  const now = new Date().toISOString();
  const id = randomUUID();
  await withTransaction(async (db) => {
    await db.sql`
      INSERT INTO record
        (id, household_id, baby_id, caregiver_id, updated_by, type_key, record_time, remark,
         field_values_json, record_type_snapshot_json, status, current_version, created_at, updated_at)
      VALUES (
        ${id}, ${input.householdId}, ${input.babyId}, ${input.caregiverId}, ${input.caregiverId}, ${type},
        ${recordTime}, ${normalized.remark}, ${JSON.stringify(normalized.fieldValues)},
        ${JSON.stringify(snapshot)}, 'active', 1, ${now}, ${now}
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
  fieldValues: unknown;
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
  if (current.status === "voided") throwConflict("作废记录必须先恢复有效状态");
  const nextRecordTime =
    input.recordTime === undefined
      ? current.recordTime
      : requireIsoTime(input.recordTime, "记录时间");
  const nextRemark =
    input.remark === undefined ? current.remark : (optionalText(input.remark, "备注") ?? null);
  const validated = await validateConfiguredRecordData({
    householdId: input.householdId,
    typeKey: current.type,
    value: recordValidationValue(input.fieldValues, nextRemark),
    mode: "edit",
    definition: current.recordTypeSnapshot,
    currentData: current.fieldValues,
  });
  if (validated === null) throw createError({ statusCode: 400, statusMessage: "记录类型不存在" });
  const normalized = normalizeValidatedData(validated);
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
      SET record_time = ${nextRecordTime}, remark = ${normalized.remark},
          field_values_json = ${JSON.stringify(normalized.fieldValues)},
          current_version = ${nextVersion}, updated_by = ${input.changedBy}, updated_at = ${now}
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
  changedBy: string;
  status: RecordStatus;
  expectedVersion?: number;
}): Promise<RecordRow> {
  await ensureSchema();
  if (!(await caregiverBelongsToHousehold(input.changedBy, input.householdId))) {
    throwNotFound("照护者不存在");
  }
  const current = await getRecordById(input.id, input.householdId);
  if (!current) throwNotFound("记录不存在");
  if (input.expectedVersion !== undefined && current.currentVersion !== input.expectedVersion) {
    throwConflict("记录已被其他照护者修改，请重新加载", { current });
  }
  if (current.status === input.status) return current;
  await withTransaction(async (db) => {
    const latest = rowsOf<{ current_version: number; status: string }>(
      await db.sql`
        SELECT current_version, status FROM record
        WHERE id = ${input.id} AND household_id = ${input.householdId} LIMIT 1
      `,
    )[0];
    if (!latest) throwNotFound("记录不存在");
    if (input.expectedVersion !== undefined && latest.current_version !== input.expectedVersion) {
      throwConflict("记录已被其他照护者修改，请重新加载");
    }
    await db.sql`
      UPDATE record
      SET status = ${input.status}, updated_by = ${input.changedBy}, updated_at = ${new Date().toISOString()}
      WHERE id = ${input.id} AND household_id = ${input.householdId}
    `;
  });
  const updated = await getRecordById(input.id, input.householdId);
  if (!updated) throw new Error("记录状态更新后无法读取");
  return updated;
}

function currentSnapshot(record: RecordRow): RecordSnapshot {
  return {
    id: `${record.id}-version-${record.currentVersion}`,
    recordId: record.id,
    version: record.currentVersion,
    type: record.type,
    recordTime: record.recordTime,
    remark: record.remark,
    fieldValues: record.fieldValues,
    recordTypeSnapshot: record.recordTypeSnapshot,
  };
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
  return [
    {
      snapshot: currentSnapshot(current),
      changedBy: current.updatedBy,
      changedByNickname: current.updatedByNickname,
      changedAt: current.updatedAt,
    },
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
