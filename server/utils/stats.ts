import type { RecordRow } from "./records";
import { listRecords } from "./records";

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

function dateKey(date: Date, granularity: StatsGranularity): string {
  if (granularity === "day") return date.toISOString().slice(0, 10);
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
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
): void {
  const previousByBucket = new Map<string, RecordRow>();
  const intervalTotals = new Map<string, { total: number; count: number }>();
  for (const record of [...records].sort((left, right) =>
    left.occurredAt.localeCompare(right.occurredAt),
  )) {
    const bucketKey = dateKey(new Date(record.occurredAt), granularity);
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
}): Promise<StatsResult> {
  const records = await listRecords({
    householdId: input.householdId,
    babyId: input.babyId,
    from: input.from,
    to: input.to,
    includeVoided: false,
  });
  const buckets = new Map<string, StatsBucket>();
  for (const record of records) {
    const key = dateKey(new Date(record.occurredAt), input.granularity);
    const bucket = buckets.get(key) ?? emptyBucket(key);
    addRecord(bucket, record);
    buckets.set(key, bucket);
  }
  addIntervals(buckets, records, input.granularity);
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
