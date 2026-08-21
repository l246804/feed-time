import { readBody } from "h3";
import { defineHandler } from "nitro";
import { createBaby } from "../../utils/babies";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const baby = await createBaby(
    requireText(body.householdId, "householdId"),
    requireText(body.name, "宝宝名称"),
  );
  return { baby };
});
