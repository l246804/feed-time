import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import {
  DEFAULT_RECORD_PAGE_SIZE,
  listRecords,
  MAX_RECORD_PAGE_SIZE,
  parseRecordQueryTime,
  type RecordCursor,
  validateRecordType,
} from "../../utils/records";
import { requireIsoTime, requireText } from "../../utils/validation";

function includeVoidedValue(value: unknown): boolean {
  if (value === undefined || value === "" || value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  throw createError({ statusCode: 400, statusMessage: "作废记录筛选值无效" });
}

function parseRecordLimit(value: unknown): number {
  if (value === undefined || value === "") return DEFAULT_RECORD_PAGE_SIZE;
  const limit = typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RECORD_PAGE_SIZE) {
    throw createError({ statusCode: 400, statusMessage: "分页条数无效" });
  }
  return limit;
}

function parseRecordCursor(query: {
  beforeTime?: unknown;
  beforeId?: unknown;
}): RecordCursor | undefined {
  const hasTime = query.beforeTime !== undefined && query.beforeTime !== "";
  const hasId = query.beforeId !== undefined && query.beforeId !== "";
  if (!hasTime && !hasId) return undefined;
  if (!hasTime || !hasId) {
    throw createError({
      statusCode: 400,
      statusMessage: "分页游标必须同时提供 beforeTime 与 beforeId",
    });
  }
  return {
    recordTime: requireIsoTime(query.beforeTime, "分页游标时间"),
    id: requireText(query.beforeId, "分页游标标识"),
  };
}

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const householdId = requireText(query.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  const type = query.type ? validateRecordType(query.type) : undefined;
  return listRecords({
    householdId,
    babyId: requireText(query.babyId, "babyId"),
    from: parseRecordQueryTime(query.from, "开始时间"),
    to: parseRecordQueryTime(query.to, "结束时间"),
    type,
    includeVoided: includeVoidedValue(query.includeVoided),
    limit: parseRecordLimit(query.limit),
    cursor: parseRecordCursor(query),
  });
});
