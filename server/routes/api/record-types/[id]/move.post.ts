import { createError, getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../../../utils/auth";
import { moveRecordType, type RecordTypeMoveDirection } from "../../../../utils/record-types";
import { asBody, requireText } from "../../../../utils/validation";

export default defineHandler(async (event) => {
  const id = getRouterParam(event, "id");
  if (!id) throw createError({ statusCode: 400, statusMessage: "记录类型标识缺失" });
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  const direction = body.direction;
  if (direction !== "up" && direction !== "down") {
    throw createError({ statusCode: 400, statusMessage: "记录类型移动方向无效" });
  }
  await requireHouseholdSession(event, householdId);
  return {
    recordTypes: await moveRecordType(householdId, id, direction as RecordTypeMoveDirection),
  };
});
