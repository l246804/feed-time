import { randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb, withTransaction, type AppDatabase } from "./db";
import {
  asBody,
  optionalBoolean,
  optionalText,
  requireNonNegativeInteger,
  requireText,
  throwNotFound,
} from "./validation";

export const RECORD_FIELD_KINDS = ["number", "text", "dictionary"] as const;
export type RecordFieldKind = (typeof RECORD_FIELD_KINDS)[number];
export const READ_ONLY_LEGACY_RECORD_TYPE_KEYS = ["feed", "special_event"] as const;

export function isReadOnlyLegacyRecordType(typeKey: string): boolean {
  return READ_ONLY_LEGACY_RECORD_TYPE_KEYS.includes(
    typeKey as (typeof READ_ONLY_LEGACY_RECORD_TYPE_KEYS)[number],
  );
}

export interface RecordFieldOption {
  id: string;
  optionKey: string;
  label: string;
  sortOrder: number;
  enabled: boolean;
  isDefault: boolean;
}

export interface RecordFieldDefinition {
  id: string;
  fieldKey: string;
  name: string;
  kind: RecordFieldKind;
  required: boolean;
  unit?: string;
  step?: number;
  defaultValue?: string | number;
  sortOrder: number;
  enabled: boolean;
  options: RecordFieldOption[];
}

export interface RecordTypeDefinition {
  id: string;
  typeKey: string;
  name: string;
  icon: string;
  sortOrder: number;
  enabled: boolean;
  fields: RecordFieldDefinition[];
}

interface TypeSeed {
  typeKey: string;
  name: string;
  icon: string;
  enabled?: boolean;
  fields: Array<{
    fieldKey: string;
    name: string;
    kind: RecordFieldKind;
    required?: boolean;
    unit?: string;
    step?: number;
    defaultValue?: string | number;
    options?: Array<string | { optionKey: string; label: string }>;
  }>;
}

export const DEFAULT_RECORD_TYPES: TypeSeed[] = [
  {
    typeKey: "breast",
    name: "母乳",
    icon: "heart",
    fields: [
      {
        fieldKey: "durationMinutes",
        name: "亲喂时长",
        kind: "number",
        required: true,
        unit: "分钟",
        step: 1,
      },
    ],
  },
  {
    typeKey: "formula",
    name: "奶粉",
    icon: "milk",
    fields: [
      {
        fieldKey: "amountMl",
        name: "奶量",
        kind: "number",
        required: true,
        unit: "ml",
        step: 5,
        defaultValue: 10,
      },
    ],
  },
  {
    typeKey: "water",
    name: "喝水",
    icon: "glass-water",
    fields: [
      {
        fieldKey: "amountMl",
        name: "水量",
        kind: "number",
        required: true,
        unit: "ml",
        step: 5,
        defaultValue: 10,
      },
    ],
  },
  {
    typeKey: "diaper",
    name: "尿布",
    icon: "package",
    fields: [
      {
        fieldKey: "urineAmount",
        name: "小便量",
        kind: "dictionary",
        options: [
          { optionKey: "small", label: "少" },
          { optionKey: "medium", label: "中" },
          { optionKey: "large", label: "多" },
          { optionKey: "very_large", label: "超多" },
        ],
        defaultValue: "medium",
      },
      {
        fieldKey: "stoolAmount",
        name: "大便量",
        kind: "dictionary",
        options: [
          { optionKey: "small", label: "少" },
          { optionKey: "medium", label: "中" },
          { optionKey: "large", label: "多" },
          { optionKey: "very_large", label: "超多" },
        ],
      },
      {
        fieldKey: "stoolShape",
        name: "大便形状",
        kind: "dictionary",
        options: [
          { optionKey: "loose", label: "稀" },
          { optionKey: "pasty", label: "糊" },
          { optionKey: "formed", label: "干" },
          { optionKey: "other", label: "其他" },
        ],
        defaultValue: "pasty",
      },
      {
        fieldKey: "stoolColor",
        name: "大便颜色",
        kind: "dictionary",
        options: [
          { optionKey: "yellow", label: "黄" },
          { optionKey: "green", label: "绿" },
          { optionKey: "brown", label: "棕" },
          { optionKey: "dark", label: "深色" },
          { optionKey: "other", label: "其他" },
        ],
        defaultValue: "yellow",
      },
    ],
  },
  {
    typeKey: "temperature",
    name: "体温",
    icon: "thermometer",
    fields: [
      {
        fieldKey: "celsius",
        name: "体温",
        kind: "number",
        required: true,
        unit: "°C",
        step: 0.1,
      },
    ],
  },
];

const LEGACY_RECORD_TYPES: Record<string, TypeSeed> = {
  feed: {
    typeKey: "feed",
    name: "旧版喂养",
    icon: "baby",
    enabled: false,
    fields: [
      { fieldKey: "breastMinutes", name: "亲喂时长", kind: "number", unit: "分钟", step: 1 },
      {
        fieldKey: "bottleBreastMilkMl",
        name: "瓶喂母乳",
        kind: "number",
        unit: "ml",
        step: 1,
      },
      { fieldKey: "formulaMl", name: "奶粉", kind: "number", unit: "ml", step: 1 },
      { fieldKey: "waterMl", name: "喝水", kind: "number", unit: "ml", step: 1 },
      { fieldKey: "solidCount", name: "辅食", kind: "number", unit: "次", step: 1 },
    ],
  },
  special_event: {
    typeKey: "special_event",
    name: "旧版特殊事件",
    icon: "sparkles",
    enabled: false,
    fields: [
      {
        fieldKey: "eventType",
        name: "事件类型",
        kind: "dictionary",
        required: true,
        options: [{ optionKey: "other", label: "其他" }],
      },
    ],
  },
};

const LEGACY_DICTIONARY_FIELDS: Record<
  string,
  Array<{ fieldKey: string; dictionaryKind: string }>
> = {
  diaper: [
    { fieldKey: "urineAmount", dictionaryKind: "diaper_amount" },
    { fieldKey: "stoolAmount", dictionaryKind: "diaper_amount" },
    { fieldKey: "stoolShape", dictionaryKind: "diaper_shape" },
    { fieldKey: "stoolColor", dictionaryKind: "diaper_color" },
  ],
  special_event: [{ fieldKey: "eventType", dictionaryKind: "special_event" }],
};

interface TypeRow {
  id: string;
  type_key: string;
  name: string;
  icon: string;
  sort_order: number;
  enabled: number;
}

interface FieldRow {
  id: string;
  record_type_id: string;
  field_key: string;
  name: string;
  kind: string;
  required: number;
  unit: string | null;
  step: number | null;
  default_value: string | null;
  sort_order: number;
  enabled: number;
}

interface OptionRow {
  id: string;
  record_field_id: string;
  option_key: string;
  label: string;
  sort_order: number;
  enabled: number;
  is_default: number;
}

interface LegacyDictionaryRow {
  item_key: string;
  label: string;
  sort_order: number;
  enabled: number;
  is_default: number;
}

interface NormalizedFieldInput {
  name: string;
  kind: RecordFieldKind;
  required: boolean;
  unit?: string;
  step?: number;
  defaultValue?: string | number;
  options: NormalizedOptionInput[];
}

interface NormalizedOptionInput {
  optionKey?: string;
  label: string;
  enabled: boolean;
  isDefault: boolean;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

function generatedKey(prefix: "type" | "field" | "option"): string {
  return `${prefix}_${randomUUID().replaceAll("-", "")}`;
}

function parseDefaultValue(row: FieldRow): string | number | undefined {
  if (row.default_value === null) return undefined;
  if (row.kind === "number") {
    const value = Number(row.default_value);
    return Number.isFinite(value) ? value : undefined;
  }
  return row.default_value;
}

async function syncLegacyDictionaryOptions(
  db: AppDatabase,
  householdId: string,
  typeId: string,
  typeKey: string,
  now: string,
): Promise<void> {
  const mappings = LEGACY_DICTIONARY_FIELDS[typeKey];
  if (!mappings) return;
  const syncState = rowsOf<{ legacy_dictionary_synced: number }>(
    await db.sql`
      SELECT legacy_dictionary_synced
      FROM record_type_definition
      WHERE id = ${typeId} AND household_id = ${householdId}
      LIMIT 1
    `,
  )[0];
  if (!syncState || syncState.legacy_dictionary_synced === 1) return;

  for (const mapping of mappings) {
    const field = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_definition
        WHERE record_type_id = ${typeId} AND field_key = ${mapping.fieldKey}
        LIMIT 1
      `,
    )[0];
    if (!field) continue;
    const legacyOptions = rowsOf<LegacyDictionaryRow>(
      await db.sql`
        SELECT item_key, label, sort_order, enabled, is_default
        FROM dictionary_item
        WHERE household_id = ${householdId} AND kind = ${mapping.dictionaryKind}
        ORDER BY sort_order ASC, label ASC
      `,
    );
    const legacyDefault = legacyOptions.find((option) => option.is_default === 1)?.item_key;
    await db.sql`
      UPDATE record_field_definition
      SET kind = 'dictionary',
          default_value = ${legacyOptions.length === 0 ? null : (legacyDefault ?? null)},
          updated_at = ${now}
      WHERE id = ${field.id}
    `;
    if (legacyOptions.length === 0) continue;
    await db.sql`DELETE FROM record_field_option WHERE record_field_id = ${field.id}`;
    for (const option of legacyOptions) {
      await db.sql`
        INSERT INTO record_field_option
          (id, record_field_id, option_key, label, sort_order, enabled, is_default,
           created_at, updated_at)
        VALUES (
          ${randomUUID()}, ${field.id}, ${option.item_key}, ${option.label},
          ${option.sort_order}, ${option.enabled}, ${option.is_default}, ${now}, ${now}
        )
      `;
    }
  }
  await db.sql`
    UPDATE record_type_definition
    SET legacy_dictionary_synced = 1, updated_at = ${now}
    WHERE id = ${typeId} AND household_id = ${householdId}
  `;
}

async function readRecordTypes(
  db: AppDatabase,
  householdId: string,
): Promise<RecordTypeDefinition[]> {
  const typeRows = rowsOf<TypeRow>(
    await db.sql`
      SELECT id, type_key, name, icon, sort_order, enabled
      FROM record_type_definition
      WHERE household_id = ${householdId}
      ORDER BY sort_order ASC, name ASC
    `,
  );
  if (typeRows.length === 0) return [];

  const fieldRows = rowsOf<FieldRow>(
    await db.sql`
      SELECT f.id, f.record_type_id, f.field_key, f.name, f.kind, f.required,
             f.unit, f.step, f.default_value, f.sort_order, f.enabled
      FROM record_field_definition f
      JOIN record_type_definition t ON t.id = f.record_type_id
      WHERE t.household_id = ${householdId}
      ORDER BY f.sort_order ASC, f.name ASC
    `,
  );
  const optionRows = rowsOf<OptionRow>(
    await db.sql`
      SELECT o.id, o.record_field_id, o.option_key, o.label, o.sort_order,
             o.enabled, o.is_default
      FROM record_field_option o
      JOIN record_field_definition f ON f.id = o.record_field_id
      JOIN record_type_definition t ON t.id = f.record_type_id
      WHERE t.household_id = ${householdId}
      ORDER BY o.sort_order ASC, o.label ASC
    `,
  );
  const optionsByField = new Map<string, RecordFieldOption[]>();
  for (const row of optionRows) {
    const options = optionsByField.get(row.record_field_id) ?? [];
    options.push({
      id: row.id,
      optionKey: row.option_key,
      label: row.label,
      sortOrder: row.sort_order,
      enabled: row.enabled === 1,
      isDefault: row.is_default === 1,
    });
    optionsByField.set(row.record_field_id, options);
  }
  const fieldsByType = new Map<string, RecordFieldDefinition[]>();
  for (const row of fieldRows) {
    const fields = fieldsByType.get(row.record_type_id) ?? [];
    fields.push({
      id: row.id,
      fieldKey: row.field_key,
      name: row.name,
      kind: row.kind as RecordFieldKind,
      required: row.required === 1,
      ...(row.unit === null ? {} : { unit: row.unit }),
      ...(row.step === null ? {} : { step: row.step }),
      ...(parseDefaultValue(row) === undefined ? {} : { defaultValue: parseDefaultValue(row) }),
      sortOrder: row.sort_order,
      enabled: row.enabled === 1,
      options: optionsByField.get(row.id) ?? [],
    });
    fieldsByType.set(row.record_type_id, fields);
  }
  return typeRows.map((row) => ({
    id: row.id,
    typeKey: row.type_key,
    name: row.name,
    icon: row.icon,
    sortOrder: row.sort_order,
    enabled: row.enabled === 1,
    fields: fieldsByType.get(row.id) ?? [],
  }));
}

async function insertTypeSeed(
  db: AppDatabase,
  householdId: string,
  seed: TypeSeed,
  sortOrder: number,
  now: string,
): Promise<void> {
  await db.sql`
    INSERT OR IGNORE INTO record_type_definition
      (id, household_id, type_key, name, icon, sort_order, enabled, created_at, updated_at)
    VALUES (
      ${randomUUID()}, ${householdId}, ${seed.typeKey}, ${seed.name}, ${seed.icon},
      ${sortOrder}, ${seed.enabled === false ? 0 : 1}, ${now}, ${now}
    )
  `;
  const type = rowsOf<{ id: string }>(
    await db.sql`
      SELECT id FROM record_type_definition
      WHERE household_id = ${householdId} AND type_key = ${seed.typeKey} LIMIT 1
    `,
  )[0];
  if (!type) throw new Error("记录类型初始化后无法读取");

  for (const [fieldOrder, field] of seed.fields.entries()) {
    const seedOptions = (field.options ?? []).map((option) => {
      const label = typeof option === "string" ? option : option.label;
      const optionKey = typeof option === "string" ? undefined : option.optionKey;
      return { label, optionKey };
    });
    const defaultOption = seedOptions.find(
      (option) => option.optionKey === field.defaultValue || option.label === field.defaultValue,
    );
    await db.sql`
      INSERT OR IGNORE INTO record_field_definition
        (id, record_type_id, field_key, name, kind, required, unit, step, default_value,
         sort_order, enabled, created_at, updated_at)
      VALUES (
        ${randomUUID()}, ${type.id}, ${field.fieldKey}, ${field.name}, ${field.kind},
        ${field.required === true ? 1 : 0}, ${field.unit ?? null}, ${field.step ?? null},
        ${
          field.defaultValue === undefined
            ? (defaultOption?.optionKey ?? defaultOption?.label ?? null)
            : String(field.defaultValue)
        },
        ${fieldOrder}, 1, ${now}, ${now}
      )
    `;
    const insertedField = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_definition
        WHERE record_type_id = ${type.id} AND field_key = ${field.fieldKey} LIMIT 1
      `,
    )[0];
    if (!insertedField) throw new Error("记录字段初始化后无法读取");
    for (const [optionOrder, option] of seedOptions.entries()) {
      const label = option.label;
      const optionKey = option.optionKey ?? `option_${field.fieldKey}_${optionOrder}`;
      const existingOption = rowsOf<{ id: string }>(
        await db.sql`
          SELECT id FROM record_field_option
          WHERE record_field_id = ${insertedField.id}
            AND (option_key = ${optionKey} OR label = ${label})
          LIMIT 1
        `,
      )[0];
      if (existingOption) continue;
      await db.sql`
        INSERT OR IGNORE INTO record_field_option
          (id, record_field_id, option_key, label, sort_order, enabled, is_default,
           created_at, updated_at)
        VALUES (
          ${randomUUID()}, ${insertedField.id}, ${optionKey}, ${label}, ${optionOrder}, 1,
          ${
            field.defaultValue === label ||
            field.defaultValue === optionKey ||
            (field.defaultValue === undefined && defaultOption?.label === label)
              ? 1
              : 0
          }, ${now}, ${now}
        )
      `;
    }
  }
  await syncLegacyDictionaryOptions(db, householdId, type.id, seed.typeKey, now);
}

export async function seedHouseholdRecordTypes(
  db: AppDatabase,
  householdId: string,
  now = new Date().toISOString(),
): Promise<void> {
  for (const [sortOrder, seed] of DEFAULT_RECORD_TYPES.entries()) {
    await insertTypeSeed(db, householdId, seed, sortOrder, now);
  }
}

// These seeds only reconstruct the catalog needed to explain an existing fixed-type record.
// A household with no such record remains an empty catalog, including after a custom type is added.
const SEEDED_RECORD_TYPE_KEYS = new Set([
  ...DEFAULT_RECORD_TYPES.map((seed) => seed.typeKey),
  ...Object.keys(LEGACY_RECORD_TYPES),
]);

async function ensureHouseholdRecordTypes(householdId: string): Promise<void> {
  await ensureSchema();
  const db = getDb();
  const household = rowsOf<{ id: string }>(
    await db.sql`SELECT id FROM household WHERE id = ${householdId} LIMIT 1`,
  )[0];
  if (!household) throwNotFound("家庭不存在");
  await withTransaction(async (transactionDb) => {
    const now = new Date().toISOString();
    const recordedTypes = rowsOf<{ type_key: string }>(
      await transactionDb.sql`
        SELECT DISTINCT type_key FROM record WHERE household_id = ${householdId}
      `,
    );
    if (recordedTypes.some((row) => SEEDED_RECORD_TYPE_KEYS.has(row.type_key))) {
      await seedHouseholdRecordTypes(transactionDb, householdId, now);
    }
    const nextLegacyOrder =
      rowsOf<{ next_order: number }>(
        await transactionDb.sql`
          SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
          FROM record_type_definition WHERE household_id = ${householdId}
        `,
      )[0]?.next_order ?? 0;
    for (const [offset, row] of recordedTypes.entries()) {
      const legacy = LEGACY_RECORD_TYPES[row.type_key];
      if (legacy) {
        await insertTypeSeed(transactionDb, householdId, legacy, nextLegacyOrder + offset, now);
      }
    }
    await transactionDb.sql`
      UPDATE record_type_definition
      SET enabled = 0, updated_at = ${now}
      WHERE household_id = ${householdId}
        AND type_key IN ('feed', 'special_event')
        AND enabled <> 0
    `;
  });
}

export async function getRecordTypes(householdId: string): Promise<RecordTypeDefinition[]> {
  await ensureHouseholdRecordTypes(householdId);
  return readRecordTypes(getDb(), householdId);
}

export async function getRecordType(
  householdId: string,
  typeKey: string,
): Promise<RecordTypeDefinition | null> {
  const types = await getRecordTypes(householdId);
  return types.find((type) => type.typeKey === typeKey) ?? null;
}

function validateFieldKind(value: unknown): RecordFieldKind {
  if (typeof value !== "string" || !RECORD_FIELD_KINDS.includes(value as RecordFieldKind)) {
    throw createError({ statusCode: 400, statusMessage: "字段类型无效" });
  }
  return value as RecordFieldKind;
}

function positiveNumber(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须是大于 0 的数字` });
  }
  return value;
}

function normalizeOptions(value: unknown, fieldName: string): NormalizedOptionInput[] {
  if (!Array.isArray(value)) {
    throw createError({ statusCode: 400, statusMessage: `${fieldName}必须填写字典选项` });
  }
  const options = value.map((rawOption) => {
    const option = typeof rawOption === "string" ? {} : asBody(rawOption);
    const label = requireText(
      typeof rawOption === "string" ? rawOption : option.label,
      `${fieldName}字典选项`,
    );
    const optionKey = optionalText(option.optionKey, `${fieldName}字典选项标识`);
    return {
      ...(optionKey === undefined ? {} : { optionKey }),
      label,
      enabled: optionalBoolean(option.enabled, `${fieldName}字典选项启用状态`) ?? true,
      isDefault: optionalBoolean(option.isDefault, `${fieldName}字典默认选项`) ?? false,
    };
  });
  if (options.length === 0) {
    throw createError({ statusCode: 400, statusMessage: `${fieldName}至少需要一个字典选项` });
  }
  if (new Set(options.map((option) => option.label)).size !== options.length) {
    throw createError({ statusCode: 400, statusMessage: `${fieldName}字典选项不能重复` });
  }
  const explicitKeys = options.flatMap((option) => (option.optionKey ? [option.optionKey] : []));
  if (new Set(explicitKeys).size !== explicitKeys.length) {
    throw createError({ statusCode: 400, statusMessage: `${fieldName}字典选项标识不能重复` });
  }
  if (options.filter((option) => option.isDefault).length > 1) {
    throw createError({ statusCode: 400, statusMessage: `${fieldName}只能设置一个默认选项` });
  }
  if (options.some((option) => option.isDefault && !option.enabled)) {
    throw createError({ statusCode: 400, statusMessage: `${fieldName}默认选项必须处于启用状态` });
  }
  return options;
}

function optionalNonNegativeNumber(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须是大于等于 0 的数字` });
  }
  return value;
}

function normalizeDefaultValue(
  value: unknown,
  kind: RecordFieldKind,
  step: number | undefined,
  options: NormalizedOptionInput[],
  fieldName: string,
): string | number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (kind === "number") {
    const numberValue = optionalNonNegativeNumber(value, `${fieldName}默认值`);
    if (numberValue === undefined) return undefined;
    if (step !== undefined && !followsStep(numberValue, step)) {
      throw createError({
        statusCode: 400,
        statusMessage: `${fieldName}默认值必须按 ${step} 步进填写`,
      });
    }
    return numberValue;
  }
  const textValue = requireText(value, `${fieldName}默认值`);
  if (kind === "dictionary") {
    const matching = options.find(
      (option) => option.optionKey === textValue || option.label === textValue,
    );
    if (!matching) {
      throw createError({ statusCode: 400, statusMessage: `${fieldName}默认值必须是有效字典选项` });
    }
    return matching.optionKey ?? matching.label;
  }
  return textValue;
}

function normalizeFieldInput(value: unknown): NormalizedFieldInput {
  const input = asBody(value);
  const name = requireText(input.name, "字段名称");
  const kind = validateFieldKind(input.kind);
  const required = optionalBoolean(input.required, "字段必填状态") ?? false;
  const unit = kind === "number" ? optionalText(input.unit, "数值单位") : undefined;
  const step = kind === "number" ? (positiveNumber(input.step, "数值步进") ?? 1) : undefined;
  const options = kind === "dictionary" ? normalizeOptions(input.options, name) : [];
  const defaultValue = normalizeDefaultValue(input.defaultValue, kind, step, options, name);
  return {
    name,
    kind,
    required,
    ...(unit === undefined ? {} : { unit }),
    ...(step === undefined ? {} : { step }),
    ...(defaultValue === undefined ? {} : { defaultValue }),
    options,
  };
}

function normalizeFields(value: unknown): NormalizedFieldInput[] {
  if (!Array.isArray(value)) {
    throw createError({ statusCode: 400, statusMessage: "记录字段格式无效" });
  }
  if (value.length > 20) {
    throw createError({ statusCode: 400, statusMessage: "每个记录类型最多包含 20 个字段" });
  }
  const fields = value.map((raw) => normalizeFieldInput(raw));
  const names = fields.map((field) => field.name);
  if (new Set(names).size !== names.length) {
    throw createError({ statusCode: 400, statusMessage: "同一记录类型内字段名称不能重复" });
  }
  return fields;
}

function validateRecordTypeName(value: unknown): string {
  const name = requireText(value, "记录类型名称");
  if (name.length > 40) {
    throw createError({ statusCode: 400, statusMessage: "记录类型名称不能超过 40 个字" });
  }
  return name;
}

export async function createRecordType(
  householdId: string,
  input: { name: unknown; icon?: unknown; fields: unknown },
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const name = validateRecordTypeName(input.name);
  const icon = optionalText(input.icon, "记录类型图标") ?? "notebook-pen";
  const fields = normalizeFields(input.fields);
  const typeKey = generatedKey("type");
  const now = new Date().toISOString();
  await withTransaction(async (db) => {
    const sortOrder =
      rowsOf<{ next_order: number }>(
        await db.sql`
          SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
          FROM record_type_definition WHERE household_id = ${householdId}
        `,
      )[0]?.next_order ?? 0;
    const typeId = randomUUID();
    await db.sql`
      INSERT INTO record_type_definition
        (id, household_id, type_key, name, icon, sort_order, enabled, created_at, updated_at)
      VALUES (${typeId}, ${householdId}, ${typeKey}, ${name}, ${icon}, ${sortOrder}, 1, ${now}, ${now})
    `;
    for (const [fieldOrder, field] of fields.entries()) {
      const fieldId = randomUUID();
      const fieldKey = generatedKey("field");
      await db.sql`
        INSERT INTO record_field_definition
          (id, record_type_id, field_key, name, kind, required, unit, step, default_value,
           sort_order, enabled, created_at, updated_at)
        VALUES (
          ${fieldId}, ${typeId}, ${fieldKey}, ${field.name}, ${field.kind},
          ${field.required ? 1 : 0}, ${field.unit ?? null}, ${field.step ?? null},
          ${field.defaultValue === undefined ? null : String(field.defaultValue)},
          ${fieldOrder}, 1, ${now}, ${now}
        )
      `;
      for (const [optionOrder, option] of field.options.entries()) {
        const optionKey = option.optionKey ?? generatedKey("option");
        await db.sql`
          INSERT INTO record_field_option
            (id, record_field_id, option_key, label, sort_order, enabled, is_default,
             created_at, updated_at)
          VALUES (
            ${randomUUID()}, ${fieldId}, ${optionKey}, ${option.label}, ${optionOrder},
            ${option.enabled ? 1 : 0}, ${
              option.isDefault ||
              field.defaultValue === option.label ||
              field.defaultValue === optionKey
                ? 1
                : 0
            }, ${now}, ${now}
          )
        `;
      }
    }
  });
  const created = await getRecordType(householdId, typeKey);
  if (!created) throw new Error("记录类型创建后无法读取");
  return created;
}

export async function updateRecordType(
  householdId: string,
  id: string,
  input: { name?: unknown; icon?: unknown; enabled?: unknown; sortOrder?: unknown },
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const existing = rowsOf<TypeRow>(
    await getDb().sql`
      SELECT id, type_key, name, icon, sort_order, enabled
      FROM record_type_definition
      WHERE id = ${id} AND household_id = ${householdId}
      LIMIT 1
    `,
  )[0];
  if (!existing) throwNotFound("记录类型不存在");
  if (isReadOnlyLegacyRecordType(existing.type_key)) {
    throw createError({ statusCode: 400, statusMessage: "旧版记录类型只用于查看历史" });
  }
  const name = input.name === undefined ? existing.name : validateRecordTypeName(input.name);
  const icon = input.icon === undefined ? existing.icon : requireText(input.icon, "记录类型图标");
  const enabled = optionalBoolean(input.enabled, "记录类型启用状态") ?? existing.enabled === 1;
  const sortOrder =
    input.sortOrder === undefined
      ? existing.sort_order
      : requireNonNegativeInteger(input.sortOrder, "记录类型顺序");
  await getDb().sql`
    UPDATE record_type_definition
    SET name = ${name}, icon = ${icon}, enabled = ${enabled ? 1 : 0},
        sort_order = ${sortOrder}, updated_at = ${new Date().toISOString()}
    WHERE id = ${id} AND household_id = ${householdId}
  `;
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("记录类型更新后无法读取");
  return updated;
}

export type RecordTypeMoveDirection = "up" | "down";

async function rewriteRecordTypeOrder(
  db: AppDatabase,
  householdId: string,
  orderedTypeIds: string[],
  now: string,
): Promise<void> {
  for (const [sortOrder, typeId] of orderedTypeIds.entries()) {
    await db.sql`
      UPDATE record_type_definition
      SET sort_order = ${sortOrder}, updated_at = ${now}
      WHERE id = ${typeId} AND household_id = ${householdId}
    `;
  }
}

export async function moveRecordType(
  householdId: string,
  id: string,
  direction: RecordTypeMoveDirection,
): Promise<RecordTypeDefinition[]> {
  await ensureHouseholdRecordTypes(householdId);
  if (direction !== "up" && direction !== "down") {
    throw createError({ statusCode: 400, statusMessage: "记录类型移动方向无效" });
  }

  await withTransaction(async (db) => {
    const rows = rowsOf<TypeRow>(
      await db.sql`
        SELECT id, type_key, name, icon, sort_order, enabled
        FROM record_type_definition
        WHERE household_id = ${householdId}
        ORDER BY sort_order ASC, name ASC, id ASC
      `,
    );
    const currentIndex = rows.findIndex((row) => row.id === id);
    if (currentIndex < 0) throwNotFound("记录类型不存在");
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= rows.length) return;
    [rows[currentIndex], rows[targetIndex]] = [rows[targetIndex], rows[currentIndex]];
    await rewriteRecordTypeOrder(
      db,
      householdId,
      rows.map((row) => row.id),
      new Date().toISOString(),
    );
  });

  return getRecordTypes(householdId);
}

export async function deleteRecordType(
  householdId: string,
  id: string,
): Promise<RecordTypeDefinition[]> {
  await ensureHouseholdRecordTypes(householdId);
  await withTransaction(async (db) => {
    const existing = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_type_definition
        WHERE id = ${id} AND household_id = ${householdId}
        LIMIT 1
      `,
    )[0];
    if (!existing) throwNotFound("记录类型不存在");
    await db.sql`
      DELETE FROM record_type_definition
      WHERE id = ${id} AND household_id = ${householdId}
    `;
    const remaining = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_type_definition
        WHERE household_id = ${householdId}
        ORDER BY sort_order ASC, name ASC, id ASC
      `,
    );
    await rewriteRecordTypeOrder(
      db,
      householdId,
      remaining.map((row) => row.id),
      new Date().toISOString(),
    );
  });
  return getRecordTypes(householdId);
}

interface OwnedFieldRow {
  id: string;
  record_type_id: string;
  type_key: string;
  field_key: string;
  name: string;
  kind: string;
  required: number;
  unit: string | null;
  step: number | null;
  default_value: string | null;
  sort_order: number;
  enabled: number;
}

interface OwnedOptionRow {
  id: string;
  record_field_id: string;
  type_key: string;
  field_kind: string;
  option_key: string;
  label: string;
  sort_order: number;
  enabled: number;
  field_enabled: number;
  is_default: number;
}

function hasInput(input: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

function hasDefinedInput(input: Record<string, unknown>, key: string): boolean {
  return hasInput(input, key) && input[key] !== undefined;
}

function assertEditableRecordType(typeKey: string): void {
  if (isReadOnlyLegacyRecordType(typeKey)) {
    throw createError({ statusCode: 400, statusMessage: "旧版记录类型只用于查看历史" });
  }
}

function normalizedOptionsFromRows(rows: OwnedOptionRow[]): NormalizedOptionInput[] {
  return rows.map((row) => ({
    optionKey: row.option_key,
    label: row.label,
    enabled: row.enabled === 1,
    isDefault: row.is_default === 1,
  }));
}

async function insertNormalizedField(
  db: AppDatabase,
  recordTypeId: string,
  field: NormalizedFieldInput,
  sortOrder: number,
  now: string,
  fieldKey = generatedKey("field"),
): Promise<string> {
  const fieldId = randomUUID();
  const persistedOptions = field.options.map((option) => ({
    ...option,
    optionKey: option.optionKey ?? generatedKey("option"),
  }));
  const defaultOption =
    field.kind === "dictionary"
      ? persistedOptions.find(
          (option) =>
            option.isDefault ||
            option.optionKey === field.defaultValue ||
            option.label === field.defaultValue,
        )
      : undefined;
  const persistedDefault =
    defaultOption?.optionKey ??
    (field.defaultValue === undefined ? null : String(field.defaultValue));
  await db.sql`
    INSERT INTO record_field_definition
      (id, record_type_id, field_key, name, kind, required, unit, step, default_value,
       sort_order, enabled, created_at, updated_at)
    VALUES (
      ${fieldId}, ${recordTypeId}, ${fieldKey}, ${field.name}, ${field.kind},
      ${field.required ? 1 : 0}, ${field.unit ?? null}, ${field.step ?? null},
      ${persistedDefault}, ${sortOrder}, 1, ${now}, ${now}
    )
  `;
  for (const [optionOrder, option] of persistedOptions.entries()) {
    await db.sql`
      INSERT INTO record_field_option
        (id, record_field_id, option_key, label, sort_order, enabled, is_default,
         created_at, updated_at)
      VALUES (
        ${randomUUID()}, ${fieldId}, ${option.optionKey}, ${option.label}, ${optionOrder},
        ${option.enabled ? 1 : 0},
        ${option.isDefault || option.optionKey === persistedDefault ? 1 : 0}, ${now}, ${now}
      )
    `;
  }
  return fieldId;
}

async function rewriteRecordFieldOrder(
  db: AppDatabase,
  recordTypeId: string,
  orderedFieldIds: string[],
  now: string,
): Promise<void> {
  for (const [sortOrder, fieldId] of orderedFieldIds.entries()) {
    await db.sql`
      UPDATE record_field_definition
      SET sort_order = ${sortOrder}, updated_at = ${now}
      WHERE id = ${fieldId} AND record_type_id = ${recordTypeId}
    `;
  }
}

async function rewriteRecordFieldOptionOrder(
  db: AppDatabase,
  recordFieldId: string,
  orderedOptionIds: string[],
  now: string,
): Promise<void> {
  for (const [sortOrder, optionId] of orderedOptionIds.entries()) {
    await db.sql`
      UPDATE record_field_option
      SET sort_order = ${sortOrder}, updated_at = ${now}
      WHERE id = ${optionId} AND record_field_id = ${recordFieldId}
    `;
  }
}

async function getOwnedField(householdId: string, id: string): Promise<OwnedFieldRow> {
  const existing = rowsOf<OwnedFieldRow>(
    await getDb().sql`
      SELECT f.id, f.record_type_id, t.type_key, f.field_key, f.name, f.kind, f.required,
             f.unit, f.step, f.default_value, f.sort_order, f.enabled
      FROM record_field_definition f
      JOIN record_type_definition t ON t.id = f.record_type_id
      WHERE f.id = ${id} AND t.household_id = ${householdId}
      LIMIT 1
    `,
  )[0];
  if (!existing) throwNotFound("记录字段不存在");
  assertEditableRecordType(existing.type_key);
  return existing;
}

async function getOwnedOption(householdId: string, id: string): Promise<OwnedOptionRow> {
  const existing = rowsOf<OwnedOptionRow>(
    await getDb().sql`
      SELECT o.id, o.record_field_id, t.type_key, f.kind AS field_kind,
             o.option_key, o.label, o.sort_order, o.enabled, f.enabled AS field_enabled,
             o.is_default
      FROM record_field_option o
      JOIN record_field_definition f ON f.id = o.record_field_id
      JOIN record_type_definition t ON t.id = f.record_type_id
      WHERE o.id = ${id} AND t.household_id = ${householdId}
      LIMIT 1
    `,
  )[0];
  if (!existing) throwNotFound("字典选项不存在");
  assertEditableRecordType(existing.type_key);
  if (existing.field_kind !== "dictionary") {
    throw createError({ statusCode: 400, statusMessage: "只有字典字段可以编辑选项" });
  }
  return existing;
}

export async function createRecordField(
  householdId: string,
  input: {
    recordTypeId: unknown;
    name: unknown;
    kind: unknown;
    required?: unknown;
    unit?: unknown;
    step?: unknown;
    defaultValue?: unknown;
    options?: unknown;
  },
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const recordTypeId = requireText(input.recordTypeId, "recordTypeId");
  const type = rowsOf<TypeRow>(
    await getDb().sql`
      SELECT id, type_key, name, icon, sort_order, enabled
      FROM record_type_definition
      WHERE id = ${recordTypeId} AND household_id = ${householdId}
      LIMIT 1
    `,
  )[0];
  if (!type) throwNotFound("记录类型不存在");
  assertEditableRecordType(type.type_key);
  const field = normalizeFieldInput(input);
  const now = new Date().toISOString();
  await withTransaction(async (db) => {
    const sortOrder =
      rowsOf<{ next_order: number }>(
        await db.sql`
          SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
          FROM record_field_definition WHERE record_type_id = ${recordTypeId}
        `,
      )[0]?.next_order ?? 0;
    await insertNormalizedField(db, recordTypeId, field, sortOrder, now);
  });
  const updated = await getRecordType(householdId, type.type_key);
  if (!updated) throw new Error("记录字段创建后无法读取类型");
  return updated;
}

export async function updateRecordField(
  householdId: string,
  id: string,
  input: {
    enabled?: unknown;
    name?: unknown;
    kind?: unknown;
    required?: unknown;
    unit?: unknown;
    step?: unknown;
    defaultValue?: unknown;
    options?: unknown;
  },
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const existing = await getOwnedField(householdId, id);
  const enabled = optionalBoolean(input.enabled, "记录字段启用状态") ?? existing.enabled === 1;
  const hasDefinitionPatch = Object.keys(input).some(
    (key) =>
      ["name", "kind", "required", "unit", "step", "defaultValue", "options"].includes(key) &&
      input[key as keyof typeof input] !== undefined,
  );
  if (!hasDefinitionPatch) {
    if (enabled && existing.enabled === 0 && existing.kind === "dictionary") {
      const enabledOptions =
        rowsOf<{ count: number }>(
          await getDb().sql`
            SELECT COUNT(*) AS count FROM record_field_option
            WHERE record_field_id = ${id} AND enabled = 1
          `,
        )[0]?.count ?? 0;
      if (enabledOptions === 0) {
        throw createError({ statusCode: 400, statusMessage: "字典字段至少需要一个启用选项" });
      }
    }
    await getDb().sql`
      UPDATE record_field_definition
      SET enabled = ${enabled ? 1 : 0}, updated_at = ${new Date().toISOString()}
      WHERE id = ${id}
    `;
    const updated = await getRecordType(householdId, existing.type_key);
    if (!updated) throw new Error("记录字段更新后无法读取类型");
    return updated;
  }

  const currentOptions = rowsOf<OwnedOptionRow>(
    await getDb().sql`
      SELECT o.id, o.record_field_id, t.type_key, f.kind AS field_kind,
             o.option_key, o.label, o.sort_order, o.enabled, f.enabled AS field_enabled,
             o.is_default
      FROM record_field_option o
      JOIN record_field_definition f ON f.id = o.record_field_id
      JOIN record_type_definition t ON t.id = f.record_type_id
      WHERE o.record_field_id = ${id} AND t.household_id = ${householdId}
      ORDER BY o.sort_order ASC, o.label ASC
    `,
  );
  const rawField = {
    name: hasDefinedInput(input, "name") ? input.name : existing.name,
    kind: hasDefinedInput(input, "kind") ? input.kind : existing.kind,
    required: hasDefinedInput(input, "required") ? input.required : existing.required === 1,
    unit: hasDefinedInput(input, "unit") ? input.unit : existing.unit,
    step: hasDefinedInput(input, "step") ? input.step : existing.step,
    defaultValue: hasDefinedInput(input, "defaultValue")
      ? input.defaultValue
      : hasDefinedInput(input, "kind") && input.kind !== existing.kind
        ? undefined
        : parseDefaultValue(existing),
    options: hasDefinedInput(input, "options")
      ? input.options
      : normalizedOptionsFromRows(currentOptions),
  };
  const field = normalizeFieldInput(rawField);
  const kindChanged = field.kind !== existing.kind;
  const now = new Date().toISOString();
  await withTransaction(async (db) => {
    if (kindChanged) {
      await db.sql`DELETE FROM record_field_definition WHERE id = ${id}`;
      await insertNormalizedField(db, existing.record_type_id, field, existing.sort_order, now);
      return;
    }
    const persistedOptions = field.options.map((option) => ({
      ...option,
      optionKey: option.optionKey ?? generatedKey("option"),
    }));
    const defaultOption =
      field.kind === "dictionary"
        ? persistedOptions.find(
            (option) =>
              option.isDefault ||
              option.optionKey === field.defaultValue ||
              option.label === field.defaultValue,
          )
        : undefined;
    const persistedDefault =
      defaultOption?.optionKey ??
      (field.defaultValue === undefined ? null : String(field.defaultValue));
    await db.sql`
      UPDATE record_field_definition
      SET name = ${field.name}, kind = ${field.kind}, required = ${field.required ? 1 : 0},
          unit = ${field.unit ?? null}, step = ${field.step ?? null},
          default_value = ${persistedDefault}, enabled = ${enabled ? 1 : 0},
          updated_at = ${now}
      WHERE id = ${id}
    `;
    if (hasDefinedInput(input, "options")) {
      await db.sql`DELETE FROM record_field_option WHERE record_field_id = ${id}`;
      for (const [optionOrder, option] of persistedOptions.entries()) {
        await db.sql`
          INSERT INTO record_field_option
            (id, record_field_id, option_key, label, sort_order, enabled, is_default,
             created_at, updated_at)
          VALUES (
            ${randomUUID()}, ${id}, ${option.optionKey}, ${option.label}, ${optionOrder},
            ${option.enabled ? 1 : 0},
            ${option.isDefault || option.optionKey === persistedDefault ? 1 : 0}, ${now}, ${now}
          )
        `;
      }
    }
  });
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("记录字段更新后无法读取类型");
  return updated;
}

export type RecordFieldMoveDirection = "up" | "down";

export async function moveRecordField(
  householdId: string,
  id: string,
  direction: RecordFieldMoveDirection,
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  if (direction !== "up" && direction !== "down") {
    throw createError({ statusCode: 400, statusMessage: "记录字段移动方向无效" });
  }
  const existing = await getOwnedField(householdId, id);
  await withTransaction(async (db) => {
    const rows = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_definition
        WHERE record_type_id = ${existing.record_type_id}
        ORDER BY sort_order ASC, name ASC, id ASC
      `,
    );
    const currentIndex = rows.findIndex((row) => row.id === id);
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= rows.length) return;
    [rows[currentIndex], rows[targetIndex]] = [rows[targetIndex], rows[currentIndex]];
    await rewriteRecordFieldOrder(
      db,
      existing.record_type_id,
      rows.map((row) => row.id),
      new Date().toISOString(),
    );
  });
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("记录字段移动后无法读取类型");
  return updated;
}

export async function deleteRecordField(
  householdId: string,
  id: string,
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const existing = await getOwnedField(householdId, id);
  await withTransaction(async (db) => {
    await db.sql`DELETE FROM record_field_definition WHERE id = ${id}`;
    const remaining = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_definition
        WHERE record_type_id = ${existing.record_type_id}
        ORDER BY sort_order ASC, name ASC, id ASC
      `,
    );
    await rewriteRecordFieldOrder(
      db,
      existing.record_type_id,
      remaining.map((row) => row.id),
      new Date().toISOString(),
    );
  });
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("记录字段删除后无法读取类型");
  return updated;
}

export async function createRecordFieldOption(
  householdId: string,
  input: {
    recordFieldId: unknown;
    optionKey?: unknown;
    label: unknown;
    enabled?: unknown;
    isDefault?: unknown;
  },
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const recordFieldId = requireText(input.recordFieldId, "recordFieldId");
  const field = rowsOf<{ type_key: string; kind: string }>(
    await getDb().sql`
      SELECT t.type_key, f.kind
      FROM record_field_definition f
      JOIN record_type_definition t ON t.id = f.record_type_id
      WHERE f.id = ${recordFieldId} AND t.household_id = ${householdId}
      LIMIT 1
    `,
  )[0];
  if (!field) throwNotFound("记录字段不存在");
  assertEditableRecordType(field.type_key);
  if (field.kind !== "dictionary") {
    throw createError({ statusCode: 400, statusMessage: "只有字典字段可以添加选项" });
  }
  const label = requireText(input.label, "字典选项");
  const optionKey = optionalText(input.optionKey, "字典选项标识") ?? generatedKey("option");
  const enabled = optionalBoolean(input.enabled, "字典选项启用状态") ?? true;
  const isDefault = optionalBoolean(input.isDefault, "字典默认选项") ?? false;
  if (isDefault && !enabled) {
    throw createError({ statusCode: 400, statusMessage: "默认选项必须处于启用状态" });
  }
  const now = new Date().toISOString();
  await withTransaction(async (db) => {
    const duplicate = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_option
        WHERE record_field_id = ${recordFieldId}
          AND (option_key = ${optionKey} OR label = ${label})
        LIMIT 1
      `,
    )[0];
    if (duplicate)
      throw createError({ statusCode: 400, statusMessage: "字典选项标识或名称已存在" });
    if (isDefault) {
      await db.sql`
        UPDATE record_field_option SET is_default = 0, updated_at = ${now}
        WHERE record_field_id = ${recordFieldId}
      `;
    }
    const sortOrder =
      rowsOf<{ next_order: number }>(
        await db.sql`
          SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
          FROM record_field_option WHERE record_field_id = ${recordFieldId}
        `,
      )[0]?.next_order ?? 0;
    await db.sql`
      INSERT INTO record_field_option
        (id, record_field_id, option_key, label, sort_order, enabled, is_default,
         created_at, updated_at)
      VALUES (${randomUUID()}, ${recordFieldId}, ${optionKey}, ${label}, ${sortOrder},
              ${enabled ? 1 : 0}, ${isDefault ? 1 : 0}, ${now}, ${now})
    `;
    if (isDefault) {
      await db.sql`
        UPDATE record_field_definition SET default_value = ${optionKey}, updated_at = ${now}
        WHERE id = ${recordFieldId}
      `;
    }
  });
  const updated = await getRecordType(householdId, field.type_key);
  if (!updated) throw new Error("字典选项创建后无法读取类型");
  return updated;
}

export async function updateRecordFieldOption(
  householdId: string,
  id: string,
  input: {
    enabled?: unknown;
    optionKey?: unknown;
    label?: unknown;
    isDefault?: unknown;
  },
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const existing = await getOwnedOption(householdId, id);
  const enabled = optionalBoolean(input.enabled, "字典选项启用状态") ?? existing.enabled === 1;
  const optionKey = hasDefinedInput(input, "optionKey")
    ? (optionalText(input.optionKey, "字典选项标识") ?? existing.option_key)
    : existing.option_key;
  const label = hasDefinedInput(input, "label")
    ? requireText(input.label, "字典选项")
    : existing.label;
  const isDefault =
    enabled && (optionalBoolean(input.isDefault, "字典默认选项") ?? existing.is_default === 1);
  const duplicate = rowsOf<{ id: string }>(
    await getDb().sql`
      SELECT id FROM record_field_option
      WHERE record_field_id = ${existing.record_field_id} AND id <> ${id}
        AND (option_key = ${optionKey} OR label = ${label})
      LIMIT 1
    `,
  )[0];
  if (duplicate) throw createError({ statusCode: 400, statusMessage: "字典选项标识或名称已存在" });
  if (!enabled && existing.enabled === 1 && existing.field_enabled === 1) {
    const enabledSiblings =
      rowsOf<{ count: number }>(
        await getDb().sql`
          SELECT COUNT(*) AS count FROM record_field_option
          WHERE record_field_id = ${existing.record_field_id}
            AND id <> ${id} AND enabled = 1
        `,
      )[0]?.count ?? 0;
    if (enabledSiblings === 0) {
      throw createError({
        statusCode: 400,
        statusMessage: "启用中的字典字段至少保留一个选项，请先停用字段",
      });
    }
  }
  const now = new Date().toISOString();
  await withTransaction(async (db) => {
    if (isDefault) {
      await db.sql`
        UPDATE record_field_option SET is_default = 0, updated_at = ${now}
        WHERE record_field_id = ${existing.record_field_id} AND id <> ${id}
      `;
    }
    await db.sql`
      UPDATE record_field_option
      SET option_key = ${optionKey}, label = ${label}, enabled = ${enabled ? 1 : 0},
          is_default = ${isDefault && enabled ? 1 : 0}, updated_at = ${now}
      WHERE id = ${id}
    `;
    await db.sql`
      UPDATE record_field_definition
      SET default_value = CASE
        WHEN ${isDefault && enabled ? 1 : 0} = 1 THEN ${optionKey}
        WHEN default_value = ${existing.option_key} THEN NULL
        ELSE default_value END,
        updated_at = ${now}
      WHERE id = ${existing.record_field_id}
    `;
  });
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("字典选项更新后无法读取类型");
  return updated;
}

export type RecordFieldOptionMoveDirection = "up" | "down";

export async function moveRecordFieldOption(
  householdId: string,
  id: string,
  direction: RecordFieldOptionMoveDirection,
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  if (direction !== "up" && direction !== "down") {
    throw createError({ statusCode: 400, statusMessage: "字典选项移动方向无效" });
  }
  const existing = await getOwnedOption(householdId, id);
  await withTransaction(async (db) => {
    const rows = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_option
        WHERE record_field_id = ${existing.record_field_id}
        ORDER BY sort_order ASC, label ASC, id ASC
      `,
    );
    const currentIndex = rows.findIndex((row) => row.id === id);
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= rows.length) return;
    [rows[currentIndex], rows[targetIndex]] = [rows[targetIndex], rows[currentIndex]];
    await rewriteRecordFieldOptionOrder(
      db,
      existing.record_field_id,
      rows.map((row) => row.id),
      new Date().toISOString(),
    );
  });
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("字典选项移动后无法读取类型");
  return updated;
}

export async function deleteRecordFieldOption(
  householdId: string,
  id: string,
): Promise<RecordTypeDefinition> {
  await ensureHouseholdRecordTypes(householdId);
  const existing = await getOwnedOption(householdId, id);
  await withTransaction(async (db) => {
    await db.sql`DELETE FROM record_field_option WHERE id = ${id}`;
    await db.sql`
      UPDATE record_field_definition
      SET default_value = CASE
        WHEN default_value = ${existing.option_key} THEN NULL ELSE default_value END,
        updated_at = ${new Date().toISOString()}
      WHERE id = ${existing.record_field_id}
    `;
    const remaining = rowsOf<{ id: string }>(
      await db.sql`
        SELECT id FROM record_field_option
        WHERE record_field_id = ${existing.record_field_id}
        ORDER BY sort_order ASC, label ASC, id ASC
      `,
    );
    await rewriteRecordFieldOptionOrder(
      db,
      existing.record_field_id,
      remaining.map((row) => row.id),
      new Date().toISOString(),
    );
  });
  const updated = await getRecordType(householdId, existing.type_key);
  if (!updated) throw new Error("字典选项删除后无法读取类型");
  return updated;
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function followsStep(value: number, step: number): boolean {
  const quotient = value / step;
  return Math.abs(quotient - Math.round(quotient)) < 1e-9;
}

function includesHistoricalValue(
  historicalValues: Record<string, Array<string | number>> | undefined,
  fieldKey: string,
  value: unknown,
): boolean {
  return historicalValues?.[fieldKey]?.some((candidate) => candidate === value) === true;
}

export async function validateConfiguredRecordData(input: {
  householdId: string;
  typeKey: string;
  value: unknown;
  mode: "create" | "edit";
  definition?: RecordTypeDefinition;
  currentData?: Record<string, string | number>;
  historicalValues?: Record<string, Array<string | number>>;
}): Promise<Record<string, string | number> | null> {
  const definition = input.definition ?? (await getRecordType(input.householdId, input.typeKey));
  if (!definition) return null;
  if (input.mode === "create" && isReadOnlyLegacyRecordType(definition.typeKey)) {
    throw createError({ statusCode: 400, statusMessage: "旧版记录类型只用于查看历史" });
  }
  if (input.mode === "create" && !definition.enabled) {
    throw createError({ statusCode: 400, statusMessage: "记录类型已停用" });
  }
  const raw = asBody(input.value);
  const knownFields = new Map(definition.fields.map((field) => [field.fieldKey, field]));
  for (const key of Object.keys(raw)) {
    if (key !== "note" && key !== "remark" && !knownFields.has(key)) {
      throw createError({ statusCode: 400, statusMessage: `未知字段：${key}` });
    }
  }

  const result: Record<string, string | number> = {};
  const remark = optionalText(raw.remark ?? raw.note, "备注");
  if (remark !== undefined) result.remark = remark;
  let populatedFields = 0;
  for (const field of definition.fields) {
    const value = raw[field.fieldKey];
    if (isEmpty(value)) {
      if (field.required && field.enabled) {
        throw createError({ statusCode: 400, statusMessage: `${field.name}不能为空` });
      }
      continue;
    }
    if (
      !field.enabled &&
      input.currentData?.[field.fieldKey] !== value &&
      !includesHistoricalValue(input.historicalValues, field.fieldKey, value)
    ) {
      throw createError({ statusCode: 400, statusMessage: `${field.name}已停用` });
    }
    if (field.kind === "number") {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        throw createError({
          statusCode: 400,
          statusMessage: `${field.name}必须是大于等于 0 的数字`,
        });
      }
      if (field.step !== undefined && !followsStep(value, field.step)) {
        throw createError({
          statusCode: 400,
          statusMessage: `${field.name}必须按 ${field.step}${field.unit ? ` ${field.unit}` : ""} 步进填写`,
        });
      }
      result[field.fieldKey] = value;
    } else if (field.kind === "text") {
      result[field.fieldKey] = requireText(value, field.name);
    } else {
      if (typeof value !== "string") {
        throw createError({ statusCode: 400, statusMessage: `${field.name}必须选择字典项` });
      }
      const option = field.options.find(
        (candidate) =>
          (candidate.enabled ||
            input.currentData?.[field.fieldKey] === candidate.optionKey ||
            input.currentData?.[field.fieldKey] === candidate.label ||
            includesHistoricalValue(input.historicalValues, field.fieldKey, candidate.optionKey) ||
            includesHistoricalValue(input.historicalValues, field.fieldKey, candidate.label)) &&
          (candidate.optionKey === value || candidate.label === value),
      );
      if (!option) {
        if (
          input.mode === "edit" &&
          (input.currentData?.[field.fieldKey] === value ||
            includesHistoricalValue(input.historicalValues, field.fieldKey, value))
        ) {
          result[field.fieldKey] = value;
          populatedFields += 1;
          continue;
        }
        throw createError({ statusCode: 400, statusMessage: `${field.name}不是有效的字典项` });
      }
      result[field.fieldKey] = option.optionKey;
    }
    populatedFields += 1;
  }
  if (definition.fields.some((field) => field.enabled) && populatedFields === 0) {
    throw createError({ statusCode: 400, statusMessage: "至少填写一个记录字段" });
  }
  return result;
}
