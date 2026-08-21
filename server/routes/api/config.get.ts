import { getQuery } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { getHouseholdConfig } from "../../utils/config";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const householdId = requireText(getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return { config: await getHouseholdConfig(householdId) };
});
