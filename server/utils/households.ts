import { randomUUID } from "node:crypto";
import { ensureSchema, getDb } from "./db";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomInviteCode(): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)];
  }
  return code;
}

export interface CreatedHousehold {
  householdId: string;
  householdName: string;
  inviteCode: string;
  caregiverId: string;
}

export async function createHousehold(
  name: string,
  nickname: string,
  deviceKey?: string,
): Promise<CreatedHousehold> {
  await ensureSchema();
  const db = getDb();
  const householdId = randomUUID();
  const caregiverId = randomUUID();
  const now = new Date().toISOString();
  let inviteCode = "";
  let inserted = false;
  for (let attempt = 0; attempt < 10 && !inserted; attempt += 1) {
    inviteCode = randomInviteCode();
    try {
      await db.sql`INSERT INTO household (id, name, invite_code, created_at) VALUES (${householdId}, ${name}, ${inviteCode}, ${now})`;
      inserted = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("UNIQUE")) throw error;
    }
  }
  if (!inserted) {
    throw new Error("无法生成唯一的邀请码");
  }
  if (!inviteCode) {
    throw new Error("无法生成唯一的邀请码");
  }
  await db.sql`
    INSERT INTO caregiver (id, household_id, nickname, device_key, created_at)
    VALUES (${caregiverId}, ${householdId}, ${nickname}, ${deviceKey ?? null}, ${now})
  `;
  return { householdId, householdName: name, inviteCode, caregiverId };
}

export interface JoinedHousehold {
  householdId: string;
  householdName: string;
  caregiverId: string;
}

export async function joinHousehold(
  code: string,
  nickname: string,
  deviceKey?: string,
): Promise<JoinedHousehold | null> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } =
    await db.sql`SELECT id, name FROM household WHERE invite_code = ${code} LIMIT 1`;
  if (rows.length === 0) return null;
  const household = rows[0] as unknown as { id: string; name: string };
  const caregiverId = randomUUID();
  await db.sql`
    INSERT INTO caregiver (id, household_id, nickname, device_key, created_at)
    VALUES (${caregiverId}, ${household.id}, ${nickname}, ${deviceKey ?? null}, ${new Date().toISOString()})
  `;
  return { householdId: household.id, householdName: household.name, caregiverId };
}

export async function caregiverExists(caregiverId: string): Promise<boolean> {
  await ensureSchema();
  const db = getDb();
  const { rows = [] } =
    await db.sql`SELECT 1 AS hit FROM caregiver WHERE id = ${caregiverId} LIMIT 1`;
  return rows.length > 0;
}
