import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { updateRecordFieldOption } from "../../../utils/record-types";
import { asBody, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "字典选项标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    recordType: await updateRecordFieldOption(householdId, id, {
      enabled: body.enabled,
      optionKey: body.optionKey,
      label: body.label,
      isDefault: body.isDefault,
    }),
  };
});
