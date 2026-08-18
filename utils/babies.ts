import { randomUUID } from "node:crypto";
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
