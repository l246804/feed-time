import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { updateRecord } from "../../../utils/records";
import {
  asBody,
  optionalIsoTime,
  requirePositiveInteger,
  requireText,
} from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录标识缺失" });
  const body = asBody(await readBody(event));
  return {
    record: await updateRecord({
      id,
      householdId: requireText(body.householdId, "householdId"),
      changedBy: requireText(body.changedBy ?? body.caregiverId, "changedBy"),
      expectedVersion: requirePositiveInteger(body.expectedVersion ?? body.version, "版本号"),
      occurredAt: optionalIsoTime(body.occurredAt),
      data: body.data,
    }),
  };
});
