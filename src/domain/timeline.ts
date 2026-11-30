import type { RecordItem } from "../types/app";

export interface DayGroup {
  day: string;
  groups: RecordGroup[];
}

export interface RecordGroup {
  startAt: string;
  records: RecordItem[];
}

export function recordTimeOf(record: Pick<RecordItem, "recordTime">): string {
  return record.recordTime;
}

export function compareRecordsDescending(left: RecordItem, right: RecordItem): number {
  const byTime = Date.parse(recordTimeOf(right)) - Date.parse(recordTimeOf(left));
  if (byTime !== 0) return byTime;
  if (left.id === right.id) return 0;
  return right.id < left.id ? -1 : 1;
}

export function sortRecordsDescending(records: RecordItem[]): RecordItem[] {
  return [...records].sort(compareRecordsDescending);
}

export function localDayKey(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function groupRecordsByDay(records: RecordItem[], windowMinutes: number): DayGroup[] {
  const byDay = new Map<string, RecordItem[]>();
  for (const record of records) {
    const day = localDayKey(recordTimeOf(record));
    const dayRecords = byDay.get(day) ?? [];
    dayRecords.push(record);
    byDay.set(day, dayRecords);
  }

  return [...byDay.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([day, dayRecords]) => ({
      day,
      groups: groupRecords(dayRecords, windowMinutes),
    }));
}

export function groupRecords(records: RecordItem[], windowMinutes: number): RecordGroup[] {
  const chronological = [...records].sort(
    (left, right) => Date.parse(recordTimeOf(left)) - Date.parse(recordTimeOf(right)),
  );
  const groups: RecordGroup[] = [];
  for (const record of chronological) {
    const latest = groups.at(-1);
    if (
      !latest ||
      Date.parse(recordTimeOf(record)) - Date.parse(latest.startAt) > windowMinutes * 60_000
    ) {
      groups.push({ startAt: recordTimeOf(record), records: [record] });
    } else {
      latest.records.push(record);
    }
  }
  return groups.reverse().map((group) => ({
    startAt: group.startAt,
    records: [...group.records].sort(
      (left, right) => Date.parse(recordTimeOf(right)) - Date.parse(recordTimeOf(left)),
    ),
  }));
}

export function relativeDayLabel(day: string, now = new Date()): string | null {
  const current = localDayKey(now);
  if (day === current) return "今天";
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return day === localDayKey(yesterday) ? "昨天" : null;
}

export function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleDateString("zh-CN", {
    day: "numeric",
    month: "long",
    weekday: "short",
  });
}

export function formatDay(day: string): string {
  const date = new Date(`${day}T12:00:00`);
  return date.toLocaleDateString("zh-CN", { month: "long", day: "numeric", weekday: "short" });
}
