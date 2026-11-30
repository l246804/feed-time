import { createError, getQuery, getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { getRecordById } from "../../../utils/records";
import { requireText, throwNotFound } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录标识缺失" });
  const householdId = requireText(getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  const record = await getRecordById(id, householdId);
  if (!record) throwNotFound("记录不存在");
  return { record };
});
