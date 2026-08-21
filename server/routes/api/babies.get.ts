import { getQuery } from "h3";
import { defineHandler } from "nitro";
import { listBabies } from "../../utils/babies";
import { requireText } from "../../utils/validation";

export default defineHandler(async (event) => {
  const query = getQuery(event);
  const householdId = requireText(query.householdId, "householdId");
  const babies = await listBabies(householdId);
  return { babies };
});
