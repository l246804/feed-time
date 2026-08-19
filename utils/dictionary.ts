import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb } from "./db";

export type DictionaryKind = "amount" | "color" | "shape";

export const DICTIONARY_KINDS = new Set<DictionaryKind>(["amount", "color", "shape"]);

export const BUILTIN_DICTIONARY: Record<DictionaryKind, string[]> = {
  amount: ["少", "中", "多", "超多"],
  shape: ["稀", "糊", "干", "其他"],
  color: ["黄", "绿", "棕", "深色", "其他"],
};

/** 旧版内置形状字典（迁移判定用）。 */
const LEGACY_SHAPE_BUILTINS = ["成形", "软", "稀", "水样"];

export interface DictionaryItem {
  id: string;
  kind: DictionaryKind;
  label: string;
  sort: number;
  isBuiltin: boolean;
}

export function validateKind(value: unknown): DictionaryKind {
  if (typeof value !== "string" || !DICTIONARY_KINDS.has(value as DictionaryKind)) {
    throw createError({ statusCode: 400, statusMessage: "字典类型无效" });
  }
  return value as DictionaryKind;
}

/**
 * 已植入过旧形状字典的家庭，若内置项仍是旧全集（用户未删改），
 * 则替换为新默认；已自定义的家庭保持原样。幂等。
 */
async function migrateLegacyShapeBuiltins(householdId: string): Promise<void> {
  const db = getDb();
  const { rows = [] } = await db.sql`
    SELECT label FROM dictionary
    WHERE household_id = ${householdId} AND kind = 'shape' AND is_builtin = 1
  `;
  const builtinLabels = rows.map((row) => (row as { label: string }).label);
  if (builtinLabels.length !== LEGACY_SHAPE_BUILTINS.length) return;
  if (LEGACY_SHAPE_BUILTINS.some((label) => !builtinLabels.includes(label))) return;

  const { rows: allRows = [] } = await db.sql`
    SELECT label FROM dictionary
    WHERE household_id = ${householdId} AND kind = 'shape'
  `;
  const allLabels = allRows.map((row) => (row as { label: string }).label);
  if (BUILTIN_DICTIONARY.shape.some((label) => allLabels.includes(label))) return;

  await db.sql`
    DELETE FROM dictionary
    WHERE household_id = ${householdId} AND kind = 'shape' AND is_builtin = 1
  `;
  for (let i = 0; i < BUILTIN_DICTIONARY.shape.length; i += 1) {
    await db.sql`
      INSERT INTO dictionary (id, household_id, kind, label, sort, is_builtin)
      VALUES (${randomUUID()}, ${householdId}, 'shape', ${BUILTIN_DICTIONARY.shape[i]}, ${i}, 1)
    `;
  }
}

/** 家庭首次读取字典时植入内置推荐值（幂等）。 */
export async function seedBuiltinDictionary(householdId: string): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.sql`
    INSERT INTO household_setting (household_id, milk_default_ml, water_default_ml, quick_notes, dictionary_seeded)
    VALUES (${householdId}, 10, 10, '[]', 0)
    ON CONFLICT (household_id) DO NOTHING
  `;
  const { rows = [] } = await db.sql`
    SELECT dictionary_seeded FROM household_setting WHERE household_id = ${householdId} LIMIT 1
  `;
  if ((rows[0] as { dictionary_seeded: number }).dictionary_seeded === 1) {
    await migrateLegacyShapeBuiltins(householdId);
    return;
  }
  for (const kind of DICTIONARY_KINDS) {
    const labels = BUILTIN_DICTIONARY[kind];
    for (let i = 0; i < labels.length; i += 1) {
      await db.sql`
        INSERT INTO dictionary (id, household_id, kind, label, sort, is_builtin)
        VALUES (${randomUUID()}, ${householdId}, ${kind}, ${labels[i]}, ${i}, 1)
      `;
    }
  }
  await db.sql`
    UPDATE household_setting SET dictionary_seeded = 1 WHERE household_id = ${householdId}
  `;
}

export async function listDictionary(householdId: string): Promise<DictionaryItem[]> {
  await seedBuiltinDictionary(householdId);
  const db = getDb();
  const { rows = [] } = await db.sql`
    SELECT id, kind, label, sort, is_builtin FROM dictionary
    WHERE household_id = ${householdId}
    ORDER BY kind ASC, sort ASC, label ASC
  `;
  return rows as unknown as DictionaryItem[];
}

export async function addDictionaryItem(
  householdId: string,
  kind: DictionaryKind,
  label: string,
): Promise<DictionaryItem> {
  await ensureSchema();
  const db = getDb();
  const id = randomUUID();
  const { rows = [] } = await db.sql`
    SELECT COALESCE(MAX(sort), -1) AS max_sort FROM dictionary
    WHERE household_id = ${householdId} AND kind = ${kind}
  `;
  const sort = Number((rows[0] as { max_sort: number }).max_sort) + 1;
  try {
    await db.sql`
      INSERT INTO dictionary (id, household_id, kind, label, sort, is_builtin)
      VALUES (${id}, ${householdId}, ${kind}, ${label}, ${sort}, 0)
    `;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("UNIQUE")) {
      throw createError({ statusCode: 409, statusMessage: "该选项已存在" });
    }
    throw error;
  }
  return { id, kind, label, sort, isBuiltin: false };
}

export async function updateDictionaryItem(id: string, label: string): Promise<DictionaryItem> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } =
    await db.sql`SELECT id, kind, household_id, sort, is_builtin FROM dictionary WHERE id = ${id} LIMIT 1`;
  if (rows.length === 0) {
    throw createError({ statusCode: 404, statusMessage: "字典项不存在" });
  }
  const item = rows[0] as {
    id: string;
    kind: DictionaryKind;
    household_id: string;
    sort: number;
    is_builtin: number;
  };
  const { rows: duplicate = [] } = await db.sql`
    SELECT 1 AS hit FROM dictionary
    WHERE household_id = ${item.household_id} AND kind = ${item.kind} AND label = ${label} AND id != ${id}
    LIMIT 1
  `;
  if (duplicate.length > 0) {
    throw createError({ statusCode: 409, statusMessage: "该选项已存在" });
  }
  await db.sql`UPDATE dictionary SET label = ${label} WHERE id = ${id}`;
  return { id: item.id, kind: item.kind, label, sort: item.sort, isBuiltin: item.is_builtin === 1 };
}

export async function deleteDictionaryItem(id: string): Promise<void> {
  await ensureSchema();
  const db = getDb();
  await db.sql`DELETE FROM dictionary WHERE id = ${id}`;
}
