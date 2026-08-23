import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { updateRecordType } from "../../../utils/record-types";
import { asBody, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录类型标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    recordType: await updateRecordType(householdId, id, {
      name: body.name,
      icon: body.icon,
      enabled: body.enabled,
      sortOrder: body.sortOrder,
    }),
  };
});
