import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb, withTransaction, type AppDatabase } from "./db";
import { seedHouseholdRecordTypes } from "./record-types";
import {
  optionalBoolean,
  requireNonNegativeInteger,
  requirePositiveInteger,
  requireText,
  throwNotFound,
} from "./validation";

export const DEFAULT_ML_STEP = 5;
export const DEFAULT_MILK_ML = 10;
export const DEFAULT_WATER_ML = 10;
export const DEFAULT_GROUP_WINDOW_MINUTES = 5;

function validateMlDefault(value: number, step: number, label: string): number {
  if (value % step !== 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须按 ${step} ml 步进填写` });
  }
  return value;
}

export const DICTIONARY_KINDS = [
  "diaper_amount",
  "diaper_shape",
  "diaper_color",
  "special_event",
] as const;

export type DictionaryKind = (typeof DICTIONARY_KINDS)[number];

export interface DictionaryItem {
  id: string;
  kind: DictionaryKind;
  itemKey: string;
  label: string;
  sortOrder: number;
  enabled: boolean;
  isDefault: boolean;
}

export interface HouseholdConfig {
  householdId: string;
  mlStep: number;
  milkDefaultMl: number;
  waterDefaultMl: number;
  groupWindowMinutes: number;
  dictionaries: Record<DictionaryKind, DictionaryItem[]>;
}

interface DefaultItem {
  itemKey: string;
  label: string;
  isDefault?: boolean;
}

export const DEFAULT_DICTIONARIES: Record<DictionaryKind, DefaultItem[]> = {
  diaper_amount: [
    { itemKey: "small", label: "少" },
    { itemKey: "medium", label: "中", isDefault: true },
    { itemKey: "large", label: "多" },
    { itemKey: "very_large", label: "超多" },
  ],
  diaper_shape: [
    { itemKey: "loose", label: "稀" },
    { itemKey: "pasty", label: "糊", isDefault: true },
    { itemKey: "formed", label: "干" },
    { itemKey: "other", label: "其他" },
  ],
  diaper_color: [
    { itemKey: "yellow", label: "黄", isDefault: true },
    { itemKey: "green", label: "绿" },
    { itemKey: "brown", label: "棕" },
    { itemKey: "dark", label: "深色" },
    { itemKey: "other", label: "其他" },
  ],
  special_event: [{ itemKey: "other", label: "其他", isDefault: true }],
};

interface ConfigRow {
  household_id: string;
  ml_step: number;
  milk_default_ml: number;
  water_default_ml: number;
  group_window_minutes: number;
}

interface DictionaryRow {
  id: string;
  kind: string;
  item_key: string;
  label: string;
  sort_order: number;
  enabled: number;
  is_default: number;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

function emptyDictionaries(): Record<DictionaryKind, DictionaryItem[]> {
  return Object.fromEntries(DICTIONARY_KINDS.map((kind) => [kind, []])) as unknown as Record<
    DictionaryKind,
    DictionaryItem[]
  >;
}

function toDictionaryItem(row: DictionaryRow): DictionaryItem {
  return {
    id: row.id,
    kind: row.kind as DictionaryKind,
    itemKey: row.item_key,
    label: row.label,
    sortOrder: row.sort_order,
    enabled: row.enabled === 1,
    isDefault: row.is_default === 1,
  };
}

export function validateDictionaryKind(value: unknown): DictionaryKind {
  if (typeof value !== "string" || !DICTIONARY_KINDS.includes(value as DictionaryKind)) {
    throw createError({ statusCode: 400, statusMessage: "字典类型无效" });
  }
  return value as DictionaryKind;
}

export async function seedHouseholdConfig(
  db: AppDatabase,
  householdId: string,
  now = new Date().toISOString(),
): Promise<void> {
  await db.sql`
    INSERT OR IGNORE INTO household_config
      (household_id, ml_step, milk_default_ml, water_default_ml, group_window_minutes, created_at, updated_at)
    VALUES (
      ${householdId}, ${DEFAULT_ML_STEP}, ${DEFAULT_MILK_ML}, ${DEFAULT_WATER_ML},
      ${DEFAULT_GROUP_WINDOW_MINUTES}, ${now}, ${now}
    )
  `;

  for (const kind of DICTIONARY_KINDS) {
    const defaults = DEFAULT_DICTIONARIES[kind];
    for (const [sortOrder, item] of defaults.entries()) {
      await db.sql`
        INSERT OR IGNORE INTO dictionary_item
          (id, household_id, kind, item_key, label, sort_order, enabled, is_default, created_at, updated_at)
        VALUES (
          ${randomUUID()}, ${householdId}, ${kind}, ${item.itemKey}, ${item.label},
          ${sortOrder}, 1, ${item.isDefault === true ? 1 : 0}, ${now}, ${now}
        )
      `;
    }
  }

  await seedHouseholdRecordTypes(db, householdId, now);
}

async function ensureHouseholdConfig(householdId: string): Promise<void> {
  await ensureSchema();
  const db = getDb();
  const household = rowsOf<{ id: string }>(
    await db.sql`
    SELECT id FROM household WHERE id = ${householdId} LIMIT 1
  `,
  );
  if (household.length === 0) throwNotFound("家庭不存在");
  const existing = rowsOf<ConfigRow>(
    await db.sql`
    SELECT household_id, ml_step, milk_default_ml, water_default_ml, group_window_minutes
    FROM household_config WHERE household_id = ${householdId} LIMIT 1
  `,
  );
  if (existing.length > 0) return;
  await withTransaction((transactionDb) => seedHouseholdConfig(transactionDb, householdId));
}

export async function getHouseholdConfig(householdId: string): Promise<HouseholdConfig> {
  await ensureHouseholdConfig(householdId);
  const db = getDb();
  const configRows = rowsOf<ConfigRow>(
    await db.sql`
    SELECT household_id, ml_step, milk_default_ml, water_default_ml, group_window_minutes
    FROM household_config WHERE household_id = ${householdId} LIMIT 1
  `,
  );
  if (configRows.length === 0) throwNotFound("家庭配置不存在");

  const dictionaryRows = rowsOf<DictionaryRow>(
    await db.sql`
    SELECT id, kind, item_key, label, sort_order, enabled, is_default
    FROM dictionary_item
    WHERE household_id = ${householdId}
    ORDER BY kind ASC, sort_order ASC, label ASC
  `,
  );
  const dictionaries = emptyDictionaries();
  for (const row of dictionaryRows) {
    const item = toDictionaryItem(row);
    if (item.kind in dictionaries) dictionaries[item.kind].push(item);
  }

  const config = configRows[0];
  return {
    householdId: config.household_id,
    mlStep: config.ml_step,
    milkDefaultMl: config.milk_default_ml,
    waterDefaultMl: config.water_default_ml,
    groupWindowMinutes: config.group_window_minutes,
    dictionaries,
  };
}

export async function updateHouseholdConfig(
  householdId: string,
  input: {
    mlStep?: unknown;
    milkDefaultMl?: unknown;
    waterDefaultMl?: unknown;
    groupWindowMinutes?: unknown;
  },
): Promise<HouseholdConfig> {
  await ensureHouseholdConfig(householdId);
  const mlStep =
    input.mlStep === undefined ? undefined : requirePositiveInteger(input.mlStep, "ml 步进");
  const milkDefaultMl =
    input.milkDefaultMl === undefined
      ? undefined
      : requireNonNegativeInteger(input.milkDefaultMl, "奶粉默认量");
  const waterDefaultMl =
    input.waterDefaultMl === undefined
      ? undefined
      : requireNonNegativeInteger(input.waterDefaultMl, "喝水默认量");
  const groupWindowMinutes =
    input.groupWindowMinutes === undefined
      ? undefined
      : requirePositiveInteger(input.groupWindowMinutes, "聚合窗口");
  if (mlStep !== undefined && mlStep > 100) {
    throw createError({ statusCode: 400, statusMessage: "ml 步进不能大于 100" });
  }
  if (groupWindowMinutes !== undefined && groupWindowMinutes > 120) {
    throw createError({ statusCode: 400, statusMessage: "聚合窗口不能大于 120 分钟" });
  }
  if (
    mlStep === undefined &&
    milkDefaultMl === undefined &&
    waterDefaultMl === undefined &&
    groupWindowMinutes === undefined
  ) {
    return getHouseholdConfig(householdId);
  }

  await withTransaction(async (db) => {
    const current = rowsOf<ConfigRow>(
      await db.sql`
      SELECT household_id, ml_step, milk_default_ml, water_default_ml, group_window_minutes
      FROM household_config WHERE household_id = ${householdId} LIMIT 1
    `,
    )[0];
    if (!current) throwNotFound("家庭配置不存在");
    const effectiveMlStep = mlStep ?? current.ml_step;
    const effectiveMilkDefaultMl = milkDefaultMl ?? current.milk_default_ml;
    const effectiveWaterDefaultMl = waterDefaultMl ?? current.water_default_ml;
    validateMlDefault(effectiveMilkDefaultMl, effectiveMlStep, "奶粉默认量");
    validateMlDefault(effectiveWaterDefaultMl, effectiveMlStep, "喝水默认量");
    await db.sql`
      UPDATE household_config
      SET ml_step = ${effectiveMlStep},
          milk_default_ml = ${effectiveMilkDefaultMl},
          water_default_ml = ${effectiveWaterDefaultMl},
          group_window_minutes = ${groupWindowMinutes ?? current.group_window_minutes},
          updated_at = ${new Date().toISOString()}
      WHERE household_id = ${householdId}
    `;
  });
  return getHouseholdConfig(householdId);
}

export async function addDictionaryItem(
  householdId: string,
  input: { kind: unknown; itemKey?: unknown; label: unknown; sortOrder?: unknown },
): Promise<DictionaryItem> {
  await ensureHouseholdConfig(householdId);
  const kind = validateDictionaryKind(input.kind);
  const label = requireText(input.label, "字典名称");
  const itemKey =
    input.itemKey === undefined ? randomUUID() : requireText(input.itemKey, "字典标识");
  const sortOrder =
    input.sortOrder === undefined ? 0 : requireNonNegativeInteger(input.sortOrder, "显示顺序");
  const now = new Date().toISOString();
  try {
    await getDb().sql`
      INSERT INTO dictionary_item
        (id, household_id, kind, item_key, label, sort_order, enabled, is_default, created_at, updated_at)
      VALUES (${randomUUID()}, ${householdId}, ${kind}, ${itemKey}, ${label}, ${sortOrder}, 1, 0, ${now}, ${now})
    `;
  } catch (error) {
    if (String(error).includes("UNIQUE")) {
      throw createError({ statusCode: 409, statusMessage: "字典标识已存在" });
    }
    throw error;
  }
  const config = await getHouseholdConfig(householdId);
  const item = config.dictionaries[kind].find((candidate) => candidate.itemKey === itemKey);
  if (!item) throw new Error("字典项创建后无法读取");
  return item;
}

export async function updateDictionaryItem(
  householdId: string,
  id: string,
  input: { label?: unknown; sortOrder?: unknown; enabled?: unknown; isDefault?: unknown },
): Promise<DictionaryItem> {
  await ensureHouseholdConfig(householdId);
  const existing = rowsOf<DictionaryRow>(
    await getDb().sql`
    SELECT id, kind, item_key, label, sort_order, enabled, is_default
    FROM dictionary_item WHERE id = ${id} AND household_id = ${householdId} LIMIT 1
  `,
  )[0];
  if (!existing) throwNotFound("字典项不存在");
  const label = input.label === undefined ? existing.label : requireText(input.label, "字典名称");
  const sortOrder =
    input.sortOrder === undefined
      ? existing.sort_order
      : requireNonNegativeInteger(input.sortOrder, "显示顺序");
  const enabled =
    input.enabled === undefined
      ? existing.enabled === 1
      : optionalBoolean(input.enabled, "启用状态") === true;
  const isDefault =
    input.isDefault === undefined
      ? existing.is_default === 1
      : optionalBoolean(input.isDefault, "默认状态") === true;
  if (!enabled && isDefault) {
    throw createError({ statusCode: 400, statusMessage: "默认项不能被禁用" });
  }

  const enabledCount =
    rowsOf<{ count: number }>(
      await getDb().sql`
    SELECT COUNT(*) AS count
    FROM dictionary_item
    WHERE household_id = ${householdId} AND kind = ${existing.kind} AND enabled = 1 AND id <> ${id}
  `,
    )[0]?.count ?? 0;
  if (!enabled && existing.enabled === 1 && enabledCount === 0) {
    throw createError({ statusCode: 409, statusMessage: "每类字典至少保留一个启用项" });
  }
  if (!isDefault && existing.is_default === 1) {
    throw createError({ statusCode: 400, statusMessage: "每类字典至少保留一个默认项" });
  }

  await withTransaction(async (db) => {
    if (isDefault) {
      await db.sql`
        UPDATE dictionary_item SET is_default = 0, updated_at = ${new Date().toISOString()}
        WHERE household_id = ${householdId} AND kind = ${existing.kind}
      `;
    }
    await db.sql`
      UPDATE dictionary_item
      SET label = ${label}, sort_order = ${sortOrder}, enabled = ${enabled ? 1 : 0},
          is_default = ${isDefault ? 1 : 0}, updated_at = ${new Date().toISOString()}
      WHERE id = ${id} AND household_id = ${householdId}
    `;
  });
  const config = await getHouseholdConfig(householdId);
  const item = config.dictionaries[existing.kind as DictionaryKind].find(
    (candidate) => candidate.id === id,
  );
  if (!item) throw new Error("字典项更新后无法读取");
  return item;
}

export async function deleteDictionaryItem(householdId: string, id: string): Promise<void> {
  await ensureHouseholdConfig(householdId);
  await withTransaction(async (db) => {
    const existing = rowsOf<DictionaryRow>(
      await db.sql`
        SELECT id, kind, item_key, label, sort_order, enabled, is_default
        FROM dictionary_item WHERE id = ${id} AND household_id = ${householdId} LIMIT 1
      `,
    )[0];
    if (!existing) throwNotFound("字典项不存在");
    const remaining = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM dictionary_item
        WHERE household_id = ${householdId} AND kind = ${existing.kind}
          AND id <> ${id} AND enabled = 1
        ORDER BY sort_order ASC, id ASC
      `,
    );
    if (remaining.length === 0) {
      throw createError({ statusCode: 409, statusMessage: "每类字典至少保留一个启用项" });
    }
    await db.sql`
      UPDATE dictionary_item
      SET enabled = 0, is_default = 0, updated_at = ${new Date().toISOString()}
      WHERE id = ${id} AND household_id = ${householdId}
    `;
    if (existing.is_default === 1) {
      await db.sql`
        UPDATE dictionary_item SET is_default = 1, updated_at = ${new Date().toISOString()}
        WHERE id = ${remaining[0].id}
      `;
    }
  });
}
