import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../../utils/auth";
import { moveRecordFieldOption } from "../../../../utils/record-types";
import { asBody, requireText } from "../../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "字典选项标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  if (body.direction !== "up" && body.direction !== "down") {
    throw createError({ statusCode: 400, statusMessage: "字典选项移动方向无效" });
  }
  return {
    recordType: await moveRecordFieldOption(householdId, id, body.direction),
  };
});
