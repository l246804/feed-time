import { readBody } from "h3";
import { defineHandler } from "nitro";
import { updateHouseholdConfig } from "../../utils/config";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  return {
    config: await updateHouseholdConfig(householdId, {
      mlStep: body.mlStep,
      groupWindowMinutes: body.groupWindowMinutes,
    }),
  };
});
