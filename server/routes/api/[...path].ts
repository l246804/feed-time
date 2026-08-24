import { createError } from "h3";
import { defineHandler } from "nitro";

export default defineHandler(() => {
  throw createError({ statusCode: 404, statusMessage: "API endpoint not found" });
});
