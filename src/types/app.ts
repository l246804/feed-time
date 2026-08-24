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
  defaultValue?: number;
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
  updatedBy: string;
  updatedByNickname: string | null;
  type: RecordType;
  recordTime: string;
  remark: string | null;
  fieldValues: RecordData;
  recordTypeSnapshot: RecordTypeDefinition;
  status: RecordStatus;
  currentVersion: number;
  updatedAt: string;
}

export interface RecordSnapshot {
  id: string;
  recordId: string;
  version: number;
  type: RecordType;
  recordTime: string;
  remark: string | null;
  fieldValues: RecordData;
  recordTypeSnapshot: RecordTypeDefinition;
}

export interface RecordVersion {
  snapshot: RecordSnapshot;
  changedBy: string;
  changedByNickname: string | null;
  changedAt: string;
}

export interface HouseholdConfig {
  householdId: string;
  groupWindowMinutes: number;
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
