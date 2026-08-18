import { defineHandler } from "nitro";

export default defineHandler(() => ({
  ok: true,
  service: "feed-time",
  time: new Date().toISOString(),
}));
