import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb, withTransaction } from "./db";
import { householdExists } from "./households";
import { throwNotFound } from "./validation";

export interface BabySummary {
  id: string;
  name: string;
  createdAt: string;
}

interface BabyRow {
  id: string;
  household_id: string;
  name: string;
  created_at: string;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

function toBaby(row: BabyRow): BabySummary {
  return { id: row.id, name: row.name, createdAt: row.created_at };
}

export async function listBabies(householdId: string): Promise<BabySummary[]> {
  await ensureSchema();
  return rowsOf<BabyRow>(
    await getDb().sql`
    SELECT id, household_id, name, created_at
    FROM baby WHERE household_id = ${householdId}
    ORDER BY created_at ASC, id ASC
  `,
  ).map(toBaby);
}

export async function getBaby(babyId: string): Promise<BabyRow> {
  await ensureSchema();
  const baby = rowsOf<BabyRow>(
    await getDb().sql`
    SELECT id, household_id, name, created_at
    FROM baby WHERE id = ${babyId} LIMIT 1
  `,
  )[0];
  if (!baby) throwNotFound("宝宝不存在");
  return baby;
}

export async function babyBelongsToHousehold(
  babyId: string,
  householdId: string,
): Promise<boolean> {
  await ensureSchema();
  return (
    rowsOf<{ hit: number }>(
      await getDb().sql`
      SELECT 1 AS hit FROM baby
      WHERE id = ${babyId} AND household_id = ${householdId} LIMIT 1
    `,
    ).length > 0
  );
}

export async function householdOwnsBaby(householdId: string, babyId: string): Promise<BabyRow> {
  const baby = await getBaby(babyId);
  if (baby.household_id !== householdId) {
    throw createError({ statusCode: 404, statusMessage: "宝宝不存在" });
  }
  return baby;
}

export async function createBaby(householdId: string, name: string): Promise<BabySummary> {
  await ensureSchema();
  if (!(await householdExists(householdId))) throwNotFound("家庭不存在");
  const baby: BabyRow = {
    id: randomUUID(),
    household_id: householdId,
    name,
    created_at: new Date().toISOString(),
  };
  await getDb().sql`
    INSERT INTO baby (id, household_id, name, created_at)
    VALUES (${baby.id}, ${baby.household_id}, ${baby.name}, ${baby.created_at})
  `;
  return toBaby(baby);
}

export async function deleteBaby(householdId: string, babyId: string): Promise<void> {
  await householdOwnsBaby(householdId, babyId);
  const hasRecords =
    rowsOf<{ hit: number }>(
      await getDb().sql`
    SELECT 1 AS hit FROM record WHERE baby_id = ${babyId} LIMIT 1
  `,
    ).length > 0;
  if (hasRecords) throw createError({ statusCode: 409, statusMessage: "该宝宝已有记录，不能删除" });
  await withTransaction((db) =>
    db.sql`
    DELETE FROM baby WHERE id = ${babyId} AND household_id = ${householdId}
  `.then(() => undefined),
  );
}
