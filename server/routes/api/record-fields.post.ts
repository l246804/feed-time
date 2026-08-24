import { readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { createRecordField } from "../../utils/record-types";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    recordType: await createRecordField(householdId, {
      recordTypeId: body.recordTypeId,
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
