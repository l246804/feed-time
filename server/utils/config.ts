import { createError } from "h3";
import { ensureSchema, getDb, withTransaction, type AppDatabase } from "./db";
import { requirePositiveInteger, requireText, throwNotFound } from "./validation";

export const DEFAULT_GROUP_WINDOW_MINUTES = 5;

export interface HouseholdConfig {
  householdId: string;
  groupWindowMinutes: number;
}

interface ConfigRow {
  household_id: string;
  group_window_minutes: number;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

export async function seedHouseholdConfig(
  db: AppDatabase,
  householdId: string,
  now = new Date().toISOString(),
): Promise<void> {
  await db.sql`
    INSERT OR IGNORE INTO household_config
      (household_id, group_window_minutes, created_at, updated_at)
    VALUES (${householdId}, ${DEFAULT_GROUP_WINDOW_MINUTES}, ${now}, ${now})
  `;
}

async function ensureHouseholdConfig(householdId: string): Promise<void> {
  await ensureSchema();
  const db = getDb();
  const household = rowsOf<{ id: string }>(
    await db.sql`SELECT id FROM household WHERE id = ${householdId} LIMIT 1`,
  );
  if (household.length === 0) throwNotFound("家庭不存在");
  const existing = rowsOf<ConfigRow>(
    await db.sql`
      SELECT household_id, group_window_minutes
      FROM household_config WHERE household_id = ${householdId} LIMIT 1
    `,
  );
  if (existing.length > 0) return;
  await withTransaction((transactionDb) => seedHouseholdConfig(transactionDb, householdId));
}

export async function getHouseholdConfig(householdId: string): Promise<HouseholdConfig> {
  await ensureHouseholdConfig(householdId);
  const row = rowsOf<ConfigRow>(
    await getDb().sql`
      SELECT household_id, group_window_minutes
      FROM household_config WHERE household_id = ${householdId} LIMIT 1
    `,
  )[0];
  if (!row) throwNotFound("家庭配置不存在");
  return {
    householdId: row.household_id,
    groupWindowMinutes: row.group_window_minutes,
  };
}

export async function updateHouseholdConfig(
  householdId: string,
  input: { groupWindowMinutes?: unknown },
): Promise<HouseholdConfig> {
  await ensureHouseholdConfig(householdId);
  if (input.groupWindowMinutes === undefined) return getHouseholdConfig(householdId);
  const groupWindowMinutes = requirePositiveInteger(input.groupWindowMinutes, "聚合窗口");
  if (groupWindowMinutes > 120) {
    throw createError({ statusCode: 400, statusMessage: "聚合窗口不能大于 120 分钟" });
  }
  await getDb().sql`
    UPDATE household_config
    SET group_window_minutes = ${groupWindowMinutes}, updated_at = ${new Date().toISOString()}
    WHERE household_id = ${householdId}
  `;
  return getHouseholdConfig(householdId);
}

export function validateHouseholdId(value: unknown): string {
  return requireText(value, "householdId");
}
