import { getQuery } from "h3";
import { defineHandler } from "nitro";
import { requireHouseholdSession } from "../../utils/auth";
import { getRecordTypes } from "../../utils/record-types";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const householdId = requireText(getQuery(event).householdId, "householdId");
  await requireHouseholdSession(event, householdId);
  return { recordTypes: await getRecordTypes(householdId) };
});
