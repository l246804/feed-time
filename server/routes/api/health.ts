import { defineHandler } from "nitro";
import { getSchemaVersion } from "../../utils/db";

export default defineHandler(async () => ({
  ok: true,
  service: "feed-time",
  schemaVersion: await getSchemaVersion(),
  time: new Date().toISOString(),
}));
