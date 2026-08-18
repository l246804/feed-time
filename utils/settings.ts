import { ensureSchema, getDb } from "./db";

export interface HouseholdSettings {
  milkDefaultMl: number;
  waterDefaultMl: number;
  quickNotes: string[];
}

/** 读取家庭设置；不存在则创建默认行（奶粉/喝水默认 10ml，快捷备注为空）。 */
export async function getOrCreateSettings(householdId: string): Promise<HouseholdSettings> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } = await db.sql`
    SELECT milk_default_ml, water_default_ml, quick_notes
    FROM household_setting WHERE household_id = ${householdId} LIMIT 1
  `;
  if (rows.length === 0) {
    await db.sql`
      INSERT INTO household_setting (household_id, milk_default_ml, water_default_ml, quick_notes)
      VALUES (${householdId}, 10, 10, '[]')
    `;
    return { milkDefaultMl: 10, waterDefaultMl: 10, quickNotes: [] };
  }
  const row = rows[0] as { milk_default_ml: number; water_default_ml: number; quick_notes: string };
  return {
    milkDefaultMl: row.milk_default_ml,
    waterDefaultMl: row.water_default_ml,
    quickNotes: JSON.parse(row.quick_notes) as string[],
  };
}

export interface UpdateSettingsInput {
  householdId: string;
  milkDefaultMl?: number;
  waterDefaultMl?: number;
  quickNotes?: string[];
}

/** 部分更新家庭设置（仅更新提供的字段）。 */
export async function updateSettings(input: UpdateSettingsInput): Promise<HouseholdSettings> {
  await ensureSchema();
  const db = getDb();
  await getOrCreateSettings(input.householdId);
  if (input.milkDefaultMl !== undefined) {
    await db.sql`
      UPDATE household_setting SET milk_default_ml = ${input.milkDefaultMl}
      WHERE household_id = ${input.householdId}
    `;
  }
  if (input.waterDefaultMl !== undefined) {
    await db.sql`
      UPDATE household_setting SET water_default_ml = ${input.waterDefaultMl}
      WHERE household_id = ${input.householdId}
    `;
  }
  if (input.quickNotes !== undefined) {
    await db.sql`
      UPDATE household_setting SET quick_notes = ${JSON.stringify(input.quickNotes)}
      WHERE household_id = ${input.householdId}
    `;
  }
  return await getOrCreateSettings(input.householdId);
}
