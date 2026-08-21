import { randomInt, randomUUID } from "node:crypto";
import { createError } from "h3";
import { createCaregiverSession } from "./auth";
import { seedHouseholdConfig } from "./config";
import { ensureSchema, getDb, withTransaction } from "./db";
import { throwNotFound } from "./validation";

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomInviteCode(): string {
  let code = "";
  for (let index = 0; index < 6; index += 1) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

export interface HouseholdSummary {
  id: string;
  name: string;
  inviteCode?: string;
}

export interface CaregiverSummary {
  id: string;
  nickname: string;
}

export interface CreatedHousehold {
  household: HouseholdSummary & { inviteCode: string };
  caregiver: CaregiverSummary;
  sessionToken: string;
}

export interface JoinedHousehold {
  household: HouseholdSummary;
  caregiver: CaregiverSummary;
  sessionToken: string;
}

interface HouseholdRow {
  id: string;
  name: string;
}

interface CaregiverRow {
  id: string;
  nickname: string;
  household_id: string;
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

export async function createHousehold(name: string, nickname: string): Promise<CreatedHousehold> {
  await ensureSchema();
  const householdId = randomUUID();
  const caregiverId = randomUUID();
  const now = new Date().toISOString();
  let inviteCode = "";
  let sessionToken = "";

  await withTransaction(async (db) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = randomInviteCode();
      try {
        await db.sql`
          INSERT INTO household (id, name, invite_code, created_at)
          VALUES (${householdId}, ${name}, ${candidate}, ${now})
        `;
        inviteCode = candidate;
        break;
      } catch (error) {
        if (!String(error).includes("UNIQUE")) throw error;
      }
    }
    if (!inviteCode) throw new Error("无法生成唯一的邀请码");
    await db.sql`
      INSERT INTO caregiver (id, household_id, nickname, created_at)
      VALUES (${caregiverId}, ${householdId}, ${nickname}, ${now})
    `;
    await seedHouseholdConfig(db, householdId, now);
    sessionToken = await createCaregiverSession(db, householdId, caregiverId);
  });

  return {
    household: { id: householdId, name, inviteCode },
    caregiver: { id: caregiverId, nickname },
    sessionToken,
  };
}

export async function joinHousehold(code: string, nickname: string): Promise<JoinedHousehold> {
  await ensureSchema();
  const household = rowsOf<HouseholdRow>(
    await getDb().sql`
    SELECT id, name FROM household WHERE invite_code = ${code.toUpperCase()} LIMIT 1
  `,
  )[0];
  if (!household) throwNotFound("邀请码无效");

  const caregiver = { id: randomUUID(), nickname };
  let sessionToken = "";
  await withTransaction(async (db) => {
    await db.sql`
      INSERT INTO caregiver (id, household_id, nickname, created_at)
      VALUES (${caregiver.id}, ${household.id}, ${nickname}, ${new Date().toISOString()})
    `;
    sessionToken = await createCaregiverSession(db, household.id, caregiver.id);
  });
  return { household, caregiver, sessionToken };
}

export async function getHousehold(householdId: string): Promise<HouseholdSummary> {
  await ensureSchema();
  const row = rowsOf<HouseholdRow>(
    await getDb().sql`
    SELECT id, name FROM household WHERE id = ${householdId} LIMIT 1
  `,
  )[0];
  if (!row) throwNotFound("家庭不存在");
  return row;
}

export async function householdExists(householdId: string): Promise<boolean> {
  await ensureSchema();
  return (
    rowsOf<{ hit: number }>(
      await getDb().sql`
      SELECT 1 AS hit FROM household WHERE id = ${householdId} LIMIT 1
    `,
    ).length > 0
  );
}

export async function caregiverExists(caregiverId: string): Promise<boolean> {
  await ensureSchema();
  return (
    rowsOf<{ hit: number }>(
      await getDb().sql`
      SELECT 1 AS hit FROM caregiver WHERE id = ${caregiverId} LIMIT 1
    `,
    ).length > 0
  );
}

export async function getCaregiver(caregiverId: string): Promise<CaregiverRow> {
  await ensureSchema();
  const row = rowsOf<CaregiverRow>(
    await getDb().sql`
    SELECT id, nickname, household_id FROM caregiver WHERE id = ${caregiverId} LIMIT 1
  `,
  )[0];
  if (!row) throwNotFound("照护者不存在");
  return row;
}

export async function caregiverBelongsToHousehold(
  caregiverId: string,
  householdId: string,
): Promise<boolean> {
  await ensureSchema();
  return (
    rowsOf<{ hit: number }>(
      await getDb().sql`
      SELECT 1 AS hit FROM caregiver
      WHERE id = ${caregiverId} AND household_id = ${householdId} LIMIT 1
    `,
    ).length > 0
  );
}

export function assertCaregiverBelongsToHousehold(
  caregiver: CaregiverRow | undefined,
  householdId: string,
): asserts caregiver is CaregiverRow {
  if (!caregiver || caregiver.household_id !== householdId) {
    throw createError({ statusCode: 404, statusMessage: "照护者不存在" });
  }
}
