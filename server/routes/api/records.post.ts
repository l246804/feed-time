import { readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { createRecord, validateRecordType } from "../../utils/records";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  const session = await requireHouseholdSession(event, householdId);
  return {
    record: await createRecord({
      householdId,
      babyId: requireText(body.babyId, "babyId"),
      caregiverId: session.caregiverId,
      type: validateRecordType(body.type),
      recordTime: typeof body.recordTime === "string" ? body.recordTime : undefined,
      remark: body.remark,
      fieldValues: body.fieldValues,
      occurredAt: typeof body.occurredAt === "string" ? body.occurredAt : undefined,
      data: body.data,
    }),
  };
});
