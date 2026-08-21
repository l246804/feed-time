import { readBody } from "h3";
import { defineHandler } from "nitro";
import { getHouseholdConfig } from "../../utils/config";
import { createHousehold } from "../../utils/households";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const created = await createHousehold(
    requireText(body.name, "家庭名称"),
    requireText(body.nickname, "昵称"),
  );
  return { ...created, config: await getHouseholdConfig(created.household.id) };
});
