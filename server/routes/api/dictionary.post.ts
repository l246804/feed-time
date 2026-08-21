import { readBody } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { addDictionaryItem } from "../../utils/config";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const householdId = requireText(body.householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  const item = await addDictionaryItem(householdId, {
    kind: body.kind,
    itemKey: body.itemKey,
    label: body.label,
    sortOrder: body.sortOrder,
  });
  return { item };
});
