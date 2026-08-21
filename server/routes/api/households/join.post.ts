import { readBody } from "h3";
import { defineHandler } from "nitro";
import {
  clearJoinAttempts,
  enforceJoinRateLimit,
  recordFailedJoinAttempt,
} from "../../../utils/auth";
import { getHouseholdConfig } from "../../../utils/config";
import { joinHousehold } from "../../../utils/households";
import { asBody, requireText } from "../../../utils/validation";

export default defineHandler(async (event) => {
  enforceJoinRateLimit(event);
  const body = asBody(await readBody(event));
  let joined;
  try {
    joined = await joinHousehold(
      requireText(body.code, "邀请码"),
      requireText(body.nickname, "昵称"),
    );
  } catch (error) {
    recordFailedJoinAttempt(event);
    throw error;
  }
  clearJoinAttempts(event);
  return { ...joined, config: await getHouseholdConfig(joined.household.id) };
});
