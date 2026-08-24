export const RECORD_TYPES = ["feed", "diaper", "temperature", "special_event"] as const;
export type RecordType = string;
export type RecordStatus = "active" | "voided";
export type RecordData = Record<string, string | number>;

export type RecordFieldKind = "number" | "text" | "dictionary";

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

export interface RecordItem {
  id: string;
  householdId: string;
  babyId: string;
  caregiverId: string;
  caregiverNickname: string | null;
  type: RecordType;
  recordTime?: string;
  remark?: string | null;
  fieldValues?: RecordData;
  recordTypeSnapshot?: RecordTypeDefinition;
  currentVersion?: number;
  // Legacy aliases are removed after the remaining UI panels migrate.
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
  recordTime?: string;
  remark?: string | null;
  fieldValues?: RecordData;
  recordTypeSnapshot?: RecordTypeDefinition;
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
  mlStep: number | null;
  milkDefaultMl: number | null;
  waterDefaultMl: number | null;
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
