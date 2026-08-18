import { createError, getQuery } from "h3";
import { defineHandler } from "nitro";
import { householdExists } from "../../utils/babies";
import { listDictionary } from "../../utils/dictionary";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const householdId = requireText(query.householdId, "householdId");
  if (!(await householdExists(householdId))) {
    throw createError({ statusCode: 404, statusMessage: "家庭不存在" });
  }
  const items = await listDictionary(householdId);
  return {
    dictionary: {
      amount: items.filter((item) => item.kind === "amount"),
      color: items.filter((item) => item.kind === "color"),
      shape: items.filter((item) => item.kind === "shape"),
    },
  };
});
