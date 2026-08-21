import { createError, readBody } from "h3";
import { defineHandler } from "nitro";
import { babyExists } from "../../utils/babies";
import { caregiverExists } from "../../utils/households";
import { createRecord, validateRecordType } from "../../utils/records";
import { requireIsoTime, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const body = (await readBody(event)) as Record<string, unknown>;
  const babyId = requireText(body?.babyId, "babyId");
  const caregiverId = requireText(body?.caregiverId, "caregiverId");
  const type = validateRecordType(body?.type);
  if (!(await babyExists(babyId))) {
    throw createError({ statusCode: 404, statusMessage: "宝宝不存在" });
  }
  if (!(await caregiverExists(caregiverId))) {
    throw createError({ statusCode: 404, statusMessage: "照护者不存在" });
  }
  const occurredAt =
    body?.occurredAt !== undefined && body.occurredAt !== null
      ? requireIsoTime(body.occurredAt)
      : undefined;
  const record = await createRecord({ babyId, caregiverId, type, occurredAt, data: body?.data });
  return { record };
});
