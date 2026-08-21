import { getQuery } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { listBabies } from "../../utils/babies";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const householdId = requireText(getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return { babies: await listBabies(householdId) };
});
