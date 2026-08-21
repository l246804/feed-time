import { createError, readBody } from "h3";
import { defineHandler } from "nitro";
import { householdExists } from "../../utils/babies";
import { addDictionaryItem, validateKind } from "../../utils/dictionary";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown>;
  const householdId = requireText(body?.householdId, "householdId");
  const kind = validateKind(body?.kind);
  const label = requireText(body?.label, "选项名称");
  if (!(await householdExists(householdId))) {
    throw createError({ statusCode: 404, statusMessage: "家庭不存在" });
  }
  const item = await addDictionaryItem(householdId, kind, label);
  return { item };
});
