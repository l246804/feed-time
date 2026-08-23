import type { RecordRow } from "./records";
import { listRecords } from "./records";
import { createError } from "h3";
import { getRecordTypes, type RecordTypeDefinition } from "./record-types";

export type StatsGranularity = "day" | "week";

export interface StatsBucket {
  bucket: string;
  types: StatsTypeTotal[];
  feedCount: number;
  breastMinutes: number;
  bottleBreastMilkMl: number;
  formulaMl: number;
  waterMl: number;
  solidCount: number;
  diaperCount: number;
  stoolCount: number;
  temperatureCount: number;
  avgIntervalMinutes: number | null;
}

export interface StatsNumericTotal {
  fieldKey: string;
  name: string;
  unit?: string;
  total: number;
}

export interface StatsTypeTotal {
  typeKey: string;
  name: string;
  count: number;
  numericTotals: StatsNumericTotal[];
}

export interface TemperatureSample {
  occurredAt: string;
  celsius: number;
}

export interface StatsResult {
  stats: StatsBucket[];
  totals: StatsTypeTotal[];
  recentTemperatures: TemperatureSample[];
}

interface MutableTypeTotal {
  typeKey: string;
  name: string;
  count: number;
  numericTotals: Map<string, StatsNumericTotal>;
}

function numeric(data: Record<string, string | number>, key: string): number {
  const value = data[key];
  return typeof value === "number" ? value : 0;
}

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = dateFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      calendar: "gregory",
      day: "2-digit",
      month: "2-digit",
      numberingSystem: "latn",
      timeZone,
      year: "numeric",
    });
    dateFormatters.set(timeZone, formatter);
  }
  return formatter;
}

export function validateTimeZone(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw createError({ statusCode: 400, statusMessage: "时区不能为空" });
  }
  const timeZone = value.trim();
  try {
    formatterFor(timeZone).format();
  } catch {
    throw createError({ statusCode: 400, statusMessage: "时区格式无效" });
  }
  return timeZone;
}

function calendarDate(date: Date, timeZone: string): CalendarDate {
  const parts = formatterFor(timeZone).formatToParts(date);
  const part = (type: "year" | "month" | "day") =>
    Number(parts.find((candidate) => candidate.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

function dateKey(date: Date, granularity: StatsGranularity, timeZone: string): string {
  const local = calendarDate(date, timeZone);
  if (granularity === "day") {
    return `${local.year}-${String(local.month).padStart(2, "0")}-${String(local.day).padStart(2, "0")}`;
  }

  const thursday = new Date(Date.UTC(local.year, local.month - 1, local.day));
  const weekday = (thursday.getUTCDay() + 6) % 7;
  thursday.setUTCDate(thursday.getUTCDate() - weekday + 3);
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const firstWeekday = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstWeekday + 3);
  const week = 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / 604_800_000);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function emptyBucket(bucket: string): StatsBucket {
  return {
    bucket,
    types: [],
    feedCount: 0,
    breastMinutes: 0,
    bottleBreastMilkMl: 0,
    formulaMl: 0,
    waterMl: 0,
    solidCount: 0,
    diaperCount: 0,
    stoolCount: 0,
    temperatureCount: 0,
    avgIntervalMinutes: null,
  };
}

function addGenericRecord(
  totals: Map<string, MutableTypeTotal>,
  record: RecordRow,
  definition: RecordTypeDefinition | undefined,
): void {
  const total = totals.get(record.type) ?? {
    typeKey: record.type,
    name: definition?.name ?? record.type,
    count: 0,
    numericTotals: new Map<string, StatsNumericTotal>(),
  };
  total.count += 1;
  const numericFields = definition
    ? definition.fields.filter((field) => field.kind === "number")
    : Object.entries(record.data)
        .filter(([key, value]) => key !== "note" && typeof value === "number")
        .map(([key]) => ({ key, name: key, unit: undefined }));
  for (const field of numericFields) {
    const value = record.data[field.key];
    if (typeof value !== "number") continue;
    const current = total.numericTotals.get(field.key) ?? {
      fieldKey: field.key,
      name: field.name,
      ...(field.unit ? { unit: field.unit } : {}),
      total: 0,
    };
    current.total += value;
    total.numericTotals.set(field.key, current);
  }
  totals.set(record.type, total);
}

function serializeTotals(
  totals: Map<string, MutableTypeTotal>,
  definitions: Map<string, RecordTypeDefinition>,
): StatsTypeTotal[] {
  return [...totals.values()]
    .sort((left, right) => {
      const leftOrder = definitions.get(left.typeKey)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
      const rightOrder = definitions.get(right.typeKey)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
      return leftOrder - rightOrder || left.name.localeCompare(right.name);
    })
    .map((total) => ({
      typeKey: total.typeKey,
      name: total.name,
      count: total.count,
      numericTotals: [...total.numericTotals.values()].map((numericTotal) => ({
        ...numericTotal,
        total: Math.round(numericTotal.total * 1_000_000_000) / 1_000_000_000,
      })),
    }));
}

function addRecord(bucket: StatsBucket, record: RecordRow): void {
  if (record.type === "feed") {
    bucket.feedCount += 1;
    bucket.breastMinutes += numeric(record.data, "breastMinutes");
    bucket.bottleBreastMilkMl += numeric(record.data, "bottleBreastMilkMl");
    bucket.formulaMl += numeric(record.data, "formulaMl");
    bucket.waterMl += numeric(record.data, "waterMl");
    bucket.solidCount += numeric(record.data, "solidCount");
  } else if (record.type === "diaper") {
    bucket.diaperCount += 1;
    if (record.data.stoolAmount || record.data.stoolShape || record.data.stoolColor) {
      bucket.stoolCount += 1;
    }
  } else if (record.type === "temperature") {
    bucket.temperatureCount += 1;
  }
}

function addIntervals(
  buckets: Map<string, StatsBucket>,
  records: RecordRow[],
  granularity: StatsGranularity,
  timeZone: string,
): void {
  const previousByBucket = new Map<string, RecordRow>();
  const intervalTotals = new Map<string, { total: number; count: number }>();
  for (const record of records
    .filter((candidate) => candidate.type === "feed")
    .sort((left, right) => left.occurredAt.localeCompare(right.occurredAt))) {
    const bucketKey = dateKey(new Date(record.occurredAt), granularity, timeZone);
    const previous = previousByBucket.get(bucketKey);
    if (previous) {
      const bucket = buckets.get(bucketKey);
      if (bucket) {
        const interval = (Date.parse(record.occurredAt) - Date.parse(previous.occurredAt)) / 60_000;
        const totals = intervalTotals.get(bucketKey) ?? { total: 0, count: 0 };
        totals.total += interval;
        totals.count += 1;
        intervalTotals.set(bucketKey, totals);
      }
    }
    previousByBucket.set(bucketKey, record);
  }
  for (const bucket of buckets.values()) {
    const totals = intervalTotals.get(bucket.bucket);
    if (totals) bucket.avgIntervalMinutes = Math.round((totals.total / totals.count) * 10) / 10;
  }
}

export async function getStats(input: {
  householdId: string;
  babyId: string;
  granularity: StatsGranularity;
  from?: string;
  to?: string;
  timeZone?: string;
}): Promise<StatsResult> {
  const timeZone = validateTimeZone(input.timeZone ?? "UTC");
  const records = await listRecords({
    householdId: input.householdId,
    babyId: input.babyId,
    from: input.from,
    to: input.to,
    includeVoided: false,
  });
  const definitions = new Map(
    (await getRecordTypes(input.householdId)).map((definition) => [definition.key, definition]),
  );
  const buckets = new Map<string, StatsBucket>();
  const totalsByBucket = new Map<string, Map<string, MutableTypeTotal>>();
  const totals = new Map<string, MutableTypeTotal>();
  for (const record of records) {
    const key = dateKey(new Date(record.occurredAt), input.granularity, timeZone);
    const bucket = buckets.get(key) ?? emptyBucket(key);
    addRecord(bucket, record);
    buckets.set(key, bucket);
    const bucketTotals = totalsByBucket.get(key) ?? new Map<string, MutableTypeTotal>();
    addGenericRecord(bucketTotals, record, definitions.get(record.type));
    totalsByBucket.set(key, bucketTotals);
    addGenericRecord(totals, record, definitions.get(record.type));
  }
  addIntervals(buckets, records, input.granularity, timeZone);
  for (const bucket of buckets.values()) {
    bucket.types = serializeTotals(totalsByBucket.get(bucket.bucket) ?? new Map(), definitions);
  }
  return {
    stats: [...buckets.values()].sort((left, right) => left.bucket.localeCompare(right.bucket)),
    totals: serializeTotals(totals, definitions),
    recentTemperatures: records
      .filter((record) => record.type === "temperature")
      .slice(0, 20)
      .map((record) => ({
        occurredAt: record.occurredAt,
        celsius: numeric(record.data, "celsius"),
      })),
  };
}
