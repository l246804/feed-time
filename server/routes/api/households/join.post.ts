import { createError, readBody } from "h3";
import { defineHandler } from "nitro";
import { joinHousehold } from "../../../utils/households";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown>;
  const code = requireText(body?.code, "邀请码").toUpperCase();
  const nickname = requireText(body?.nickname, "昵称");
  const deviceKey = typeof body?.deviceKey === "string" ? body.deviceKey : undefined;
  const joined = await joinHousehold(code, nickname, deviceKey);
  if (!joined) {
    throw createError({ statusCode: 404, statusMessage: "邀请码无效" });
  }
  return {
    household: { id: joined.householdId, name: joined.householdName },
    caregiver: { id: joined.caregiverId, nickname },
  };
});
