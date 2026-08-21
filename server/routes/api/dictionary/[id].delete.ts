import { createError, getQuery, getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { deleteDictionaryItem } from "../../../utils/config";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "字典项标识缺失" });
  const householdId = requireText(getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  await deleteDictionaryItem(householdId, id);
  return { ok: true };
});
