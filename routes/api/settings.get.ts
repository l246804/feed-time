import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { householdExists } from "../../utils/babies";
import { getOrCreateSettings } from "../../utils/settings";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const householdId = requireText(query.householdId, "householdId");
  if (!(await householdExists(householdId))) {
    throw createError({ statusCode: 404, statusMessage: "家庭不存在" });
  }
  const settings = await getOrCreateSettings(householdId);
  return { settings };
});
