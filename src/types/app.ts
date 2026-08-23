export const RECORD_TYPES = ["feed", "diaper", "temperature", "special_event"] as const;
export type RecordType = string;
export type RecordStatus = "active" | "voided";
export type RecordData = Record<string, string | number>;

export type RecordFieldKind = "number" | "text" | "dictionary";

export interface RecordFieldOption {
  id: string;
  key: string;
  label: string;
  sortOrder: number;
  enabled: boolean;
  isDefault: boolean;
}

export interface RecordFieldDefinition {
  id: string;
  key: string;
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
  key: string;
  name: string;
  icon: string;
  sortOrder: number;
  enabled: boolean;
  fields: RecordFieldDefinition[];
}

export interface RecordItem {
  id: string;
  householdId: string;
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

export interface RecordSnapshot {
  id: string;
  recordId: string;
  version: number;
  type: RecordType;
  occurredAt: string;
  data: RecordData;
}

export interface RecordVersion {
  snapshot: RecordSnapshot;
  changedBy: string;
  changedByNickname: string | null;
  changedAt: string;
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

export interface Baby {
  id: string;
  name: string;
  createdAt?: string;
}

export interface Session {
  householdId: string;
  householdName: string;
  inviteCode: string;
  caregiverId: string;
  caregiverNickname: string;
  sessionToken: string;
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

export interface StatsResult {
  stats: StatsBucket[];
  totals: StatsTypeTotal[];
  recentTemperatures: { occurredAt: string; celsius: number }[];
}
