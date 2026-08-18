import { createError, readBody } from "h3";
import { defineHandler } from "nitro";
import { householdExists } from "../../utils/babies";
import { updateSettings } from "../../utils/settings";
import {
  optionalNonNegativeNumber,
  optionalStringArray,
  requireText,
} from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown>;
  const householdId = requireText(body?.householdId, "householdId");
  if (!(await householdExists(householdId))) {
    throw createError({ statusCode: 404, statusMessage: "家庭不存在" });
  }
  const settings = await updateSettings({
    householdId,
    milkDefaultMl: optionalNonNegativeNumber(body?.milkDefaultMl, "奶粉默认量"),
    waterDefaultMl: optionalNonNegativeNumber(body?.waterDefaultMl, "喝水默认量"),
    quickNotes: optionalStringArray(body?.quickNotes, "快捷备注"),
  });
  return { settings };
});
