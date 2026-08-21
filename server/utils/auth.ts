import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createError } from "h3";
import { ensureSchema, getDb, type AppDatabase } from "./db";

export interface HouseholdSession {
  householdId: string;
  caregiverId: string;
}

interface SessionRow {
  household_id: string;
  caregiver_id: string;
}

export interface RequestLike {
  req: {
    headers: Headers;
  };
  node?: {
    req?: {
      socket?: {
        remoteAddress?: string;
      };
    };
  };
}

const JOIN_RATE_WINDOW_MS = 5 * 60_000;
const JOIN_RATE_LIMIT = 10;
const JOIN_RATE_KEY_LIMIT = 1_024;
const trustedProxyAddresses = new Set(
  (process.env.FEED_TIME_TRUSTED_PROXY_ADDRESSES ?? "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean),
);
const failedJoinAttempts = new Map<string, { count: number; resetAt: number }>();

function normalizeAddress(address: string): string {
  return address.startsWith("::ffff:") ? address.slice("::ffff:".length) : address;
}

function requestClientKey(event: RequestLike): string {
  const remoteAddress = event.node?.req?.socket?.remoteAddress;
  if (remoteAddress && trustedProxyAddresses.has(normalizeAddress(remoteAddress))) {
    const forwardedAddress =
      event.req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      event.req.headers.get("cf-connecting-ip");
    if (forwardedAddress) return forwardedAddress;
  }
  return remoteAddress ?? "unknown";
}

function pruneJoinAttempts(now: number): void {
  for (const [key, attempt] of failedJoinAttempts) {
    if (attempt.resetAt <= now) failedJoinAttempts.delete(key);
  }
  while (failedJoinAttempts.size >= JOIN_RATE_KEY_LIMIT) {
    const oldestKey = failedJoinAttempts.keys().next().value;
    if (oldestKey === undefined) return;
    failedJoinAttempts.delete(oldestKey);
  }
}

export function enforceJoinRateLimit(event: RequestLike): void {
  const key = requestClientKey(event);
  const current = failedJoinAttempts.get(key);
  const now = Date.now();
  pruneJoinAttempts(now);
  if (!current || current.resetAt <= now) {
    failedJoinAttempts.delete(key);
    return;
  }
  if (current.count >= JOIN_RATE_LIMIT) {
    throw createError({ statusCode: 429, statusMessage: "邀请码尝试次数过多，请稍后再试" });
  }
}

export function recordFailedJoinAttempt(event: RequestLike): void {
  const key = requestClientKey(event);
  const now = Date.now();
  pruneJoinAttempts(now);
  const current = failedJoinAttempts.get(key);
  if (!current || current.resetAt <= now) {
    failedJoinAttempts.set(key, { count: 1, resetAt: now + JOIN_RATE_WINDOW_MS });
    return;
  }
  current.count += 1;
}

export function clearJoinAttempts(event: RequestLike): void {
  failedJoinAttempts.delete(requestClientKey(event));
}

function rowsOf<T>(result: unknown): T[] {
  const rows = (result as { rows?: T[] } | undefined)?.rows;
  return Array.isArray(rows) ? rows : [];
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createCaregiverSession(
  db: AppDatabase,
  householdId: string,
  caregiverId: string,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.sql`
    INSERT INTO caregiver_session
      (id, household_id, caregiver_id, token_hash, created_at)
    VALUES (${randomUUID()}, ${householdId}, ${caregiverId}, ${hashToken(token)}, ${new Date().toISOString()})
  `;
  return token;
}

export async function requireHouseholdSession(
  event: RequestLike,
  householdId: string,
): Promise<HouseholdSession> {
  const authorization = event.req.headers.get("authorization");
  const token = authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (!token) {
    throw createError({ statusCode: 401, statusMessage: "请先建立家庭会话" });
  }

  await ensureSchema();
  const session = rowsOf<SessionRow>(
    await getDb().sql`
      SELECT household_id, caregiver_id
      FROM caregiver_session
      WHERE token_hash = ${hashToken(token)}
      LIMIT 1
    `,
  )[0];
  if (!session) {
    throw createError({ statusCode: 401, statusMessage: "家庭会话无效，请重新加入" });
  }
  if (session.household_id !== householdId) {
    throw createError({ statusCode: 403, statusMessage: "无权访问该家庭" });
  }
  return { householdId: session.household_id, caregiverId: session.caregiver_id };
}
