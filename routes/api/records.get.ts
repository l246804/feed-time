import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { babyExists } from "../../utils/babies";
import { listRecords, validateRecordType } from "../../utils/records";
import { requireIsoTime, requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const babyId = requireText(query.babyId, "babyId");
  if (!(await babyExists(babyId))) {
    throw createError({ statusCode: 404, statusMessage: "宝宝不存在" });
  }
  const from =
    typeof query.from === "string" && query.from ? requireIsoTime(query.from) : undefined;
  const to = typeof query.to === "string" && query.to ? requireIsoTime(query.to) : undefined;
  const type =
    typeof query.type === "string" && query.type ? validateRecordType(query.type) : undefined;
  const records = await listRecords({ babyId, from, to, type });
  return { records };
});
