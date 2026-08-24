import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { updateRecordField } from "../../../utils/record-types";
import { asBody, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录字段标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    recordType: await updateRecordField(householdId, id, {
      enabled: body.enabled,
      name: body.name,
      kind: body.kind,
      required: body.required,
      unit: body.unit,
      step: body.step,
      defaultValue: body.defaultValue,
      options: body.options,
    }),
  };
});
