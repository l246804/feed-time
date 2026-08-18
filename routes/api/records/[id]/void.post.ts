import { getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { voidRecord } from "../../../../utils/records";
import { requireText } from "../../../../utils/validation";

export default defineHandler(async (event) => {
  const id = requireText(getRouterParam(event, "id"), "id");
  const body = (await readBody(event).catch(() => ({}))) as Record<string, unknown>;
  const changedBy = typeof body?.changedBy === "string" ? body.changedBy : undefined;
  const record = await voidRecord(id, changedBy);
  return { record };
});
