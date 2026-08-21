import { createError, getQuery, getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { deleteDictionaryItem } from "../../../utils/config";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "字典项标识缺失" });
  await deleteDictionaryItem(requireText(getQuery(event).householdId, "householdId"), id);
  return { ok: true };
});
