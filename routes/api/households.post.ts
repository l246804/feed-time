import { readBody } from "h3";
import { defineHandler } from "nitro";
import { createHousehold } from "../../utils/households";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown>;
  const name = requireText(body?.name, "家庭名称");
  const nickname = requireText(body?.nickname, "昵称");
  const deviceKey = typeof body?.deviceKey === "string" ? body.deviceKey : undefined;
  const created = await createHousehold(name, nickname, deviceKey);
  return {
    household: {
      id: created.householdId,
      name: created.householdName,
      inviteCode: created.inviteCode,
    },
    caregiver: { id: created.caregiverId, nickname },
  };
});
