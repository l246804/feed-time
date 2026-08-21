import { readBody } from "h3";
import { defineHandler } from "nitro";
import { addDictionaryItem } from "../../utils/config";
import { asBody, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = asBody(await readBody(event));
  const item = await addDictionaryItem(requireText(body.householdId, "householdId"), {
    kind: body.kind,
    itemKey: body.itemKey,
    label: body.label,
    sortOrder: body.sortOrder,
  });
  return { item };
});
