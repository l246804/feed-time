import { readBody } from "h3";
import { defineHandler } from "nitro";
import { createRecord, validateRecordType } from "../../utils/records";
import { asBody, optionalIsoTime, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  return {
    record: await createRecord({
      householdId: requireText(body.householdId, "householdId"),
      babyId: requireText(body.babyId, "babyId"),
      caregiverId: requireText(body.caregiverId, "caregiverId"),
      type: validateRecordType(body.type),
      occurredAt: optionalIsoTime(body.occurredAt),
      data: body.data,
    }),
  };
});
