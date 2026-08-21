import { readBody } from "h3";
import { defineHandler } from "nitro";
import { getHouseholdConfig } from "../../../utils/config";
import { joinHousehold } from "../../../utils/households";
import { asBody, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const joined = await joinHousehold(
    requireText(body.code, "邀请码"),
    requireText(body.nickname, "昵称"),
  );
  return { ...joined, config: await getHouseholdConfig(joined.household.id) };
});
