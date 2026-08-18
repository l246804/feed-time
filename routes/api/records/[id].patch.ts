import { getRouterParam, readBody } from "h3";
import { defineHandler } from "nitro";
import { updateRecord } from "../../../utils/records";
import { requireIsoTime, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  const id = requireText(getRouterParam(event, "id"), "id");
  const body = (await readBody(event)) as Record<string, unknown>;
  const changedBy = typeof body?.changedBy === "string" ? body.changedBy : undefined;
  const occurredAt =
    body?.occurredAt !== undefined && body.occurredAt !== null
      ? requireIsoTime(body.occurredAt)
      : undefined;
  const record = await updateRecord({ id, occurredAt, data: body?.data, changedBy });
  return { record };
});
