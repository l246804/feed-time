import { createError, readBody } from "h3";
import { defineHandler } from "nitro";
import { createBaby, householdExists } from "../../utils/babies";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown>;
  const householdId = requireText(body?.householdId, "householdId");
  const name = requireText(body?.name, "宝宝名称");
  if (!(await householdExists(householdId))) {
    throw createError({ statusCode: 404, statusMessage: "家庭不存在" });
  }
  const baby = await createBaby(householdId, name);
  return { baby };
});
