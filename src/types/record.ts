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

export interface RecordVersionRow {
  snapshot: RecordRow;
  changedBy: string;
  changedAt: string;
}
