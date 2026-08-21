import { getQuery } from "h3";
import { defineHandler } from "nitro";
import { getHouseholdConfig } from "../../utils/config";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const config = await getHouseholdConfig(requireText(getQuery(event).householdId, "householdId"));
  return { dictionaries: config.dictionaries };
});
