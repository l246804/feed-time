import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { getStats, type StatsGranularity, validateTimeZone } from "../../utils/stats";
import { parseRecordQueryTime } from "../../utils/records";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const householdId = requireText(query.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  const granularity = query.granularity === undefined ? "day" : query.granularity;
  if (granularity !== "day" && granularity !== "week") {
    throw createError({ statusCode: 400, statusMessage: "统计粒度无效" });
  }
  return getStats({
    householdId,
    babyId: requireText(query.babyId, "babyId"),
    granularity: granularity as StatsGranularity,
    from: parseRecordQueryTime(query.from, "开始时间"),
    to: parseRecordQueryTime(query.to, "结束时间"),
    timeZone: validateTimeZone(query.timeZone ?? "UTC"),
  });
});
