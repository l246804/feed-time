import { listRecords } from "./records";

export type StatsGranularity = "day" | "week";

export interface StatsBucket {
  bucket: string;
  milkMl: number;
  waterMl: number;
  bottleMl: number;
  breastMin: number;
  solidCount: number;
  feedCount: number;
  diaperCount: number;
  stoolCount: number;
  temperatureCount: number;
  avgIntervalMinutes: number | null;
  maxIntervalMinutes: number | null;
}

export interface TemperatureSample {
  occurredAt: string;
  celsius: number;
}

function localDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 本周一（本地时区 0 点），用于按周聚合。 */
function mondayOfWeek(date: Date): Date {
  const result = new Date(date);
  const day = result.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  result.setDate(result.getDate() + diff);
  result.setHours(0, 0, 0, 0);
  return result;
}

function emptyBucket(bucket: string): StatsBucket {
  return {
    bucket,
    milkMl: 0,
    waterMl: 0,
    bottleMl: 0,
    breastMin: 0,
    solidCount: 0,
    feedCount: 0,
    diaperCount: 0,
    stoolCount: 0,
    temperatureCount: 0,
    avgIntervalMinutes: null,
    maxIntervalMinutes: null,
  };
}

function sumNumeric(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

export interface StatsInput {
  babyId: string;
  granularity: StatsGranularity;
  from?: string;
  to?: string;
}

/**
 * 按自然日（0 点切日，本地时区）或自然周（周一起）聚合活跃记录；
 * 作废记录不计入统计；喂食间隔归入后一次喂养所在桶。
 */
export async function getStats(input: StatsInput): Promise<StatsBucket[]> {
  const records = await listRecords({
    babyId: input.babyId,
    from: input.from,
    to: input.to,
  });
  const active = records
    .filter((record) => record.status === "active")
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

  const buckets = new Map<string, StatsBucket>();
  const intervalsByBucket = new Map<string, number[]>();

  const bucketKeyOf = (date: Date): string =>
    input.granularity === "week" ? localDateKey(mondayOfWeek(date)) : localDateKey(date);

  const ensureBucket = (key: string): StatsBucket => {
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = emptyBucket(key);
      buckets.set(key, bucket);
    }
    return bucket;
  };

  for (const record of active) {
    const date = new Date(record.occurredAt);
    const bucket = ensureBucket(bucketKeyOf(date));
    if (record.type === "feed") {
      bucket.feedCount += 1;
      bucket.milkMl += sumNumeric(record.data.milk_ml);
      bucket.waterMl += sumNumeric(record.data.water_ml);
      bucket.bottleMl += sumNumeric(record.data.bottle_ml);
      bucket.breastMin += sumNumeric(record.data.breast_min);
      bucket.solidCount += sumNumeric(record.data.solid_count);
    } else if (record.type === "diaper") {
      bucket.diaperCount += 1;
      if (record.data.stool_amount) bucket.stoolCount += 1;
    } else if (typeof record.data.celsius === "number") {
      bucket.temperatureCount += 1;
    }
  }

  const feedRecords = active.filter((record) => record.type === "feed");
  for (let i = 1; i < feedRecords.length; i += 1) {
    const prev = feedRecords[i - 1];
    const curr = feedRecords[i];
    const minutes = Math.round(
      (new Date(curr.occurredAt).getTime() - new Date(prev.occurredAt).getTime()) / 60_000,
    );
    if (minutes < 0) continue;
    const key = bucketKeyOf(new Date(curr.occurredAt));
    const list = intervalsByBucket.get(key) ?? [];
    list.push(minutes);
    intervalsByBucket.set(key, list);
  }

  for (const [key, list] of intervalsByBucket) {
    const bucket = ensureBucket(key);
    bucket.avgIntervalMinutes = Math.round(
      list.reduce((sum, value) => sum + value, 0) / list.length,
    );
    bucket.maxIntervalMinutes = Math.max(...list);
  }

  return [...buckets.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));
}

/** 最近 10 条活跃体温样本（倒序），供体温列表独立消费。 */
export async function getRecentTemperatureSamples(input: {
  babyId: string;
  from?: string;
  to?: string;
}): Promise<TemperatureSample[]> {
  const records = await listRecords({
    babyId: input.babyId,
    from: input.from,
    to: input.to,
  });
  return records
    .filter(
      (record) =>
        record.status === "active" &&
        record.type === "temperature" &&
        typeof record.data.celsius === "number",
    )
    .map((record) => ({
      occurredAt: record.occurredAt,
      celsius: record.data.celsius as number,
    }))
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 10);
}
