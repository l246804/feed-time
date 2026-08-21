import type { RecordRow } from "./records";
import { listRecords } from "./records";
import { createError } from "h3";

export type StatsGranularity = "day" | "week";

export interface StatsBucket {
  bucket: string;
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

export interface TemperatureSample {
  occurredAt: string;
  celsius: number;
}

export interface StatsResult {
  stats: StatsBucket[];
  recentTemperatures: TemperatureSample[];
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
  const buckets = new Map<string, StatsBucket>();
  for (const record of records) {
    const key = dateKey(new Date(record.occurredAt), input.granularity, timeZone);
    const bucket = buckets.get(key) ?? emptyBucket(key);
    addRecord(bucket, record);
    buckets.set(key, bucket);
  }
  addIntervals(buckets, records, input.granularity, timeZone);
  return {
    stats: [...buckets.values()].sort((left, right) => left.bucket.localeCompare(right.bucket)),
    recentTemperatures: records
      .filter((record) => record.type === "temperature")
      .slice(0, 20)
      .map((record) => ({
        occurredAt: record.occurredAt,
        celsius: numeric(record.data, "celsius"),
      })),
  };
}
