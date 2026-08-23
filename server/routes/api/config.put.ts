import { readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { updateHouseholdConfig } from "../../utils/config";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return {
    config: await updateHouseholdConfig(householdId, {
      mlStep: body.mlStep,
      milkDefaultMl: body.milkDefaultMl,
      waterDefaultMl: body.waterDefaultMl,
      groupWindowMinutes: body.groupWindowMinutes,
    }),
  };
});
