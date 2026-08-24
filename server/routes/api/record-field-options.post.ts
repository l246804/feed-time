import { readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { createRecordFieldOption } from "../../utils/record-types";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    recordType: await createRecordFieldOption(householdId, {
      recordFieldId: body.recordFieldId,
      optionKey: body.optionKey,
      label: body.label,
      enabled: body.enabled,
      isDefault: body.isDefault,
    }),
  };
});
