import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { updateRecord } from "../../../utils/records";
import { asBody, requirePositiveInteger, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  const session = await requireHouseholdSession(event, householdId);
  return {
    record: await updateRecord({
      id,
      householdId,
      changedBy: session.caregiverId,
      expectedVersion: requirePositiveInteger(body.expectedVersion ?? body.version, "版本号"),
      recordTime: typeof body.recordTime === "string" ? body.recordTime : undefined,
      remark: body.remark,
      fieldValues: body.fieldValues,
      occurredAt: typeof body.occurredAt === "string" ? body.occurredAt : undefined,
      data: body.data,
    }),
  };
});
