import { createError, getQuery, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { updateDictionaryItem } from "../../../utils/config";
import { asBody, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "字典项标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId ?? getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    item: await updateDictionaryItem(householdId, id, {
      label: body.label,
      sortOrder: body.sortOrder,
      enabled: body.enabled,
      isDefault: body.isDefault,
    }),
  };
});
