import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { listRecords, parseRecordQueryTime, validateRecordType } from "../../utils/records";
import { requireText } from "../../utils/validation";

function includeVoidedValue(value: unknown): boolean {
  if (value === undefined || value === "" || value === "true" || value === "1") return true;
  if (value === "false" || value === "0") return false;
  throw createError({ statusCode: 400, statusMessage: "作废记录筛选值无效" });
}

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const householdId = requireText(query.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  const type = query.type ? validateRecordType(query.type) : undefined;
  return {
    records: await listRecords({
      householdId,
      babyId: requireText(query.babyId, "babyId"),
      from: parseRecordQueryTime(query.from, "开始时间"),
      to: parseRecordQueryTime(query.to, "结束时间"),
      type,
      includeVoided: includeVoidedValue(query.includeVoided ?? query.showVoided),
    }),
  };
});
