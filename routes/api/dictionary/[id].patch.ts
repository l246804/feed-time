import { getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { updateDictionaryItem } from "../../../utils/dictionary";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = requireText(getRouterParam(event, "id"), "id");
  const body = (await readBody(event)) as Record<string, unknown>;
  const label = requireText(body?.label, "选项名称");
  const item = await updateDictionaryItem(id, label);
  return { item };
});
