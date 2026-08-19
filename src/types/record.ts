export type RecordType = "feed" | "diaper" | "temperature";
export type RecordStatus = "active" | "voided";

export interface RecordData {
  [key: string]: string | number;
}

export interface RecordRow {
  id: string;
  babyId: string;
  caregiverId: string;
  caregiverNickname: string | null;
  type: RecordType;
  occurredAt: string;
  data: RecordData;
  status: RecordStatus;
  version: number;
  updatedAt: string;
}

export interface HouseholdSettings {
  milkDefaultMl: number;
  waterDefaultMl: number;
  quickNotes: string[];
}

export interface DictionaryItem {
  id: string;
  kind: string;
  label: string;
}

export interface RecordVersionRow {
  snapshot: RecordRow;
  changedBy: string;
  changedByNickname: string | null;
  changedAt: string;
}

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

export interface StatsResult {
  stats: StatsBucket[];
  recentTemperatures: TemperatureSample[];
}
