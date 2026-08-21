import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb } from "./db";

export interface BabyRow {
  id: string;
  name: string;
  created_at: string;
}

export async function listBabies(householdId: string): Promise<BabyRow[]> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } = await db.sql`
    SELECT id, name, created_at FROM baby
    WHERE household_id = ${householdId}
    ORDER BY created_at ASC
  `;
  return rows as unknown as BabyRow[];
}

export async function householdExists(householdId: string): Promise<boolean> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } =
    await db.sql`SELECT 1 AS hit FROM household WHERE id = ${householdId} LIMIT 1`;
  return rows.length > 0;
}

export async function babyExists(babyId: string): Promise<boolean> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } = await db.sql`SELECT 1 AS hit FROM baby WHERE id = ${babyId} LIMIT 1`;
  return rows.length > 0;
}

export async function createBaby(
  householdId: string,
  name: string,
): Promise<{ id: string; name: string }> {
  await ensureSchema();
  const db = getDb();
  const id = randomUUID();
  await db.sql`INSERT INTO baby (id, household_id, name, created_at) VALUES (${id}, ${householdId}, ${name}, ${new Date().toISOString()})`;
  return { id, name };
}

/**
 * 删除宝宝。已有记录的宝宝拒绝删除（保留历史，符合 ADR 0002 语义），
 * 仅允许删除误建的空宝宝。
 */
export async function deleteBaby(babyId: string): Promise<void> {
  await ensureSchema();
  const db = getDb();
  if (!(await babyExists(babyId))) {
    throw createError({ statusCode: 404, statusMessage: "宝宝不存在" });
  }
  const { rows = [] } = await db.sql`SELECT 1 AS hit FROM record WHERE baby_id = ${babyId} LIMIT 1`;
  if (rows.length > 0) {
    throw createError({ statusCode: 409, statusMessage: "该宝宝已有记录，不能删除" });
  }
  await db.sql`DELETE FROM baby WHERE id = ${babyId}`;
}
