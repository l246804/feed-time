import { getRouterParam } from "h3";
import { defineHandler } from "nitro";
import { getRecordVersions } from "../../../../utils/records";
import { requireText } from "../../../../utils/validation";

export default defineHandler(async (event) => {
  const id = requireText(getRouterParam(event, "id"), "id");
  const versions = await getRecordVersions(id);
  return { versions };
});
