import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../../utils/auth";
import { toggleRecordStatus, type RecordStatus } from "../../../../utils/records";
import { asBody, optionalBoolean, requireText } from "../../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录标识缺失" });
  const body = asBody(await readBody(event));
  const legacyVoid = optionalBoolean(body.voided, "作废状态");
  const status = (body.status ??
    (legacyVoid === true ? "voided" : legacyVoid === false ? "active" : undefined)) as
    | RecordStatus
    | undefined;
  if (status !== "active" && status !== "voided") {
    throw createError({ statusCode: 400, statusMessage: "状态必须是 active 或 voided" });
  }
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    record: await toggleRecordStatus({
      id,
      householdId,
      status,
      expectedVersion: typeof body.expectedVersion === "number" ? body.expectedVersion : undefined,
    }),
  };
});
