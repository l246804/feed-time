import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb } from "./db";
import { requireIsoTime } from "./validation";

export type RecordType = "feed" | "diaper" | "temperature";
export type RecordStatus = "active" | "voided";

export const RECORD_TYPES = new Set<RecordType>(["feed", "diaper", "temperature"]);

type FieldDef = { kind: "number"; min?: number } | { kind: "string" };

const RECORD_FIELD_DEFS: Record<RecordType, Record<string, FieldDef>> = {
  feed: {
    breast_min: { kind: "number", min: 0 },
    bottle_ml: { kind: "number", min: 0 },
    milk_ml: { kind: "number", min: 0 },
    water_ml: { kind: "number", min: 0 },
    solid_count: { kind: "number", min: 0 },
  },
  diaper: {
    urine_amount: { kind: "string" },
    stool_amount: { kind: "string" },
    stool_shape: { kind: "string" },
    stool_color: { kind: "string" },
  },
  temperature: {
    celsius: { kind: "number" },
  },
};

export interface RecordData {
  [key: string]: string | number;
}

export function validateRecordType(value: unknown): RecordType {
  if (typeof value !== "string" || !RECORD_TYPES.has(value as RecordType)) {
    throw createError({ statusCode: 400, statusMessage: "记录类型无效" });
  }
  return value as RecordType;
}

export function validateRecordData(type: RecordType, data: unknown): RecordData {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw createError({ statusCode: 400, statusMessage: "记录字段无效" });
  }
  const defs = RECORD_FIELD_DEFS[type];
  const result: RecordData = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (key === "note") {
      if (typeof value !== "string") {
        throw createError({ statusCode: 400, statusMessage: "备注必须是文本" });
      }
      if (value.trim()) result.note = value.trim();
      continue;
    }
    const def = defs[key];
    if (!def) {
      throw createError({ statusCode: 400, statusMessage: `未知字段：${key}` });
    }
    if (def.kind === "number") {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        throw createError({ statusCode: 400, statusMessage: `字段 ${key} 必须是数字` });
      }
      if (def.min !== undefined && value < def.min) {
        throw createError({ statusCode: 400, statusMessage: `字段 ${key} 不能小于 ${def.min}` });
      }
      result[key] = value;
    } else {
      if (typeof value !== "string" || !value.trim()) {
        throw createError({ statusCode: 400, statusMessage: `字段 ${key} 不能为空` });
      }
      result[key] = value.trim();
    }
  }
  if (Object.keys(result).length === 0) {
    throw createError({ statusCode: 400, statusMessage: "至少填写一个记录字段" });
  }
  return result;
}

export interface RecordRow {
  id: string;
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

interface RecordDbRow {
  id: string;
  baby_id: string;
  caregiver_id: string;
  caregiver_nickname: string | null;
  type: string;
  occurred_at: string;
  data_json: string;
  status: string;
  version: number;
  updated_at: string;
}

const RECORD_SELECT = `
  SELECT r.id, r.baby_id, r.caregiver_id, r.type, r.occurred_at, r.data_json,
         r.status, r.version, r.updated_at, c.nickname AS caregiver_nickname
  FROM record r
  LEFT JOIN caregiver c ON c.id = r.caregiver_id
`;

function toRecord(row: RecordDbRow): RecordRow {
  return {
    id: row.id,
    babyId: row.baby_id,
    caregiverId: row.caregiver_id,
    caregiverNickname: row.caregiver_nickname ?? null,
    type: row.type as RecordType,
    occurredAt: row.occurred_at,
    data: JSON.parse(row.data_json) as RecordData,
    status: row.status as RecordStatus,
    version: row.version,
    updatedAt: row.updated_at,
  };
}

export async function getRecordById(id: string): Promise<RecordRow | null> {
  await ensureSchema();
  const db = getDb();
  const stmt = db.prepare(`${RECORD_SELECT} WHERE r.id = ?`);
  const rows = (await stmt.bind(id).all()) as unknown as RecordDbRow[];
  return rows.length > 0 ? toRecord(rows[0]) : null;
}

export interface CreateRecordInput {
  babyId: string;
  caregiverId: string;
  type: RecordType;
  occurredAt?: string;
  data: unknown;
}

export async function createRecord(input: CreateRecordInput): Promise<RecordRow> {
  await ensureSchema();
  const db = getDb();
  const id = randomUUID();
  const occurredAt =
    input.occurredAt !== undefined ? requireIsoTime(input.occurredAt) : new Date().toISOString();
  const data = validateRecordData(input.type, input.data);
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO record (id, baby_id, caregiver_id, type, occurred_at, data_json, status, version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)
  `);
  await stmt
    .bind(
      id,
      input.babyId,
      input.caregiverId,
      input.type,
      occurredAt,
      JSON.stringify(data),
      now,
      now,
    )
    .run();
  const record = await getRecordById(id);
  if (!record) throw new Error("记录创建后无法读取");
  return record;
}

async function snapshotRecord(
  db: ReturnType<typeof getDb>,
  record: RecordRow,
  changedBy: string,
  changedAt: string,
): Promise<void> {
  const snapshot = {
    id: record.id,
    babyId: record.babyId,
    caregiverId: record.caregiverId,
    type: record.type,
    occurredAt: record.occurredAt,
    data: record.data,
    status: record.status,
    version: record.version,
    updatedAt: record.updatedAt,
  };
  const stmt = db.prepare(`
    INSERT INTO record_version (id, record_id, snapshot_json, changed_by, changed_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  await stmt.bind(randomUUID(), record.id, JSON.stringify(snapshot), changedBy, changedAt).run();
}

export interface UpdateRecordInput {
  id: string;
  occurredAt?: string;
  data?: unknown;
  changedBy?: string;
}

export async function updateRecord(input: UpdateRecordInput): Promise<RecordRow> {
  await ensureSchema();
  const db = getDb();
  const current = await getRecordById(input.id);
  if (!current) {
    throw createError({ statusCode: 404, statusMessage: "记录不存在" });
  }
  if (current.status === "voided") {
    throw createError({ statusCode: 409, statusMessage: "记录已作废，不可修改" });
  }
  const occurredAt =
    input.occurredAt !== undefined ? requireIsoTime(input.occurredAt) : current.occurredAt;
  const data =
    input.data !== undefined ? validateRecordData(current.type, input.data) : current.data;
  const changedBy = input.changedBy ?? current.caregiverId;
  const now = new Date().toISOString();
  const version = current.version + 1;
  await snapshotRecord(db, current, changedBy, now);
  const stmt = db.prepare(`
    UPDATE record SET data_json = ?, occurred_at = ?, version = ?, updated_at = ?
    WHERE id = ?
  `);
  await stmt.bind(JSON.stringify(data), occurredAt, version, now, current.id).run();
  const updated = await getRecordById(input.id);
  if (!updated) throw new Error("记录更新后无法读取");
  return updated;
}

export async function voidRecord(id: string, changedBy?: string): Promise<RecordRow> {
  await ensureSchema();
  const db = getDb();
  const current = await getRecordById(id);
  if (!current) {
    throw createError({ statusCode: 404, statusMessage: "记录不存在" });
  }
  if (current.status === "voided") {
    throw createError({ statusCode: 409, statusMessage: "记录已作废" });
  }
  const now = new Date().toISOString();
  const version = current.version + 1;
  await snapshotRecord(db, current, changedBy ?? current.caregiverId, now);
  const stmt = db.prepare(
    `UPDATE record SET status = 'voided', version = ?, updated_at = ? WHERE id = ?`,
  );
  await stmt.bind(version, now, id).run();
  const updated = await getRecordById(id);
  if (!updated) throw new Error("记录作废后无法读取");
  return updated;
}

export interface ListRecordsInput {
  babyId: string;
  from?: string;
  to?: string;
  type?: RecordType;
}

export async function listRecords(input: ListRecordsInput): Promise<RecordRow[]> {
  await ensureSchema();
  const db = getDb();
  const where = ["r.baby_id = ?"];
  const params: string[] = [input.babyId];
  if (input.from !== undefined) {
    where.push("r.occurred_at >= ?");
    params.push(input.from);
  }
  if (input.to !== undefined) {
    where.push("r.occurred_at <= ?");
    params.push(input.to);
  }
  if (input.type !== undefined) {
    where.push("r.type = ?");
    params.push(input.type);
  }
  const stmt = db.prepare(
    `${RECORD_SELECT} WHERE ${where.join(" AND ")} ORDER BY r.occurred_at DESC`,
  );
  const rows = (await stmt.bind(...params).all()) as unknown as RecordDbRow[];
  return rows.map(toRecord);
}

export interface RecordVersionRow {
  snapshot: RecordRow;
  changedBy: string;
  changedByNickname: string | null;
  changedAt: string;
}

export async function getRecordVersions(id: string): Promise<RecordVersionRow[]> {
  await ensureSchema();
  const db = getDb();
  if (!(await getRecordById(id))) {
    throw createError({ statusCode: 404, statusMessage: "记录不存在" });
  }
  const stmt = db.prepare(`
    SELECT v.snapshot_json, v.changed_by, v.changed_at, c.nickname AS changed_by_nickname
    FROM record_version v
    LEFT JOIN caregiver c ON c.id = v.changed_by
    WHERE v.record_id = ? ORDER BY v.changed_at ASC
  `);
  const rows = (await stmt.bind(id).all()) as unknown as {
    snapshot_json: string;
    changed_by: string;
    changed_at: string;
    changed_by_nickname: string | null;
  }[];
  return rows.map((row) => ({
    snapshot: JSON.parse(row.snapshot_json) as RecordRow,
    changedBy: row.changed_by,
    changedByNickname: row.changed_by_nickname,
    changedAt: row.changed_at,
  }));
}
