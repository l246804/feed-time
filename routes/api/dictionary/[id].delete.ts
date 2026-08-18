import { getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { deleteDictionaryItem } from "../../../utils/dictionary";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = requireText(getRouterParam(event, "id"), "id");
  await deleteDictionaryItem(id);
  return { ok: true };
});
