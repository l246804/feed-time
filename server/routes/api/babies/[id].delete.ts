import { createError, getQuery, getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../utils/auth";
import { deleteBaby } from "../../../utils/babies";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "babyId 不能为空" });
  const householdId = requireText(getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  await deleteBaby(householdId, id);
  return { ok: true };
});
