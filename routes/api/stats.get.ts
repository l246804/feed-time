import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { babyExists } from "../../utils/babies";
import { getRecentTemperatureSamples, getStats } from "../../utils/stats";
import { requireIsoTime, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const babyId = requireText(query.babyId, "babyId");
  if (!(await babyExists(babyId))) {
    throw createError({ statusCode: 404, statusMessage: "宝宝不存在" });
  }
  const granularity = query.granularity === "week" ? "week" : "day";
  const from =
    typeof query.from === "string" && query.from ? requireIsoTime(query.from) : undefined;
  const to = typeof query.to === "string" && query.to ? requireIsoTime(query.to) : undefined;
  const [stats, recentTemperatures] = await Promise.all([
    getStats({ babyId, granularity, from, to }),
    getRecentTemperatureSamples({ babyId, from, to }),
  ]);
  return { stats, recentTemperatures };
});
