import { getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { deleteBaby } from "../../../utils/babies";
import { requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = requireText(getRouterParam(event, "id"), "id");
  await deleteBaby(id);
  return { ok: true };
});
