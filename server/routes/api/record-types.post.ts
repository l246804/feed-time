import { readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { createRecordType } from "../../utils/record-types";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    recordType: await createRecordType(householdId, {
      name: body.name,
      icon: body.icon,
      fields: body.fields,
    }),
  };
});
