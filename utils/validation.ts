import { createError } from "h3";

/** 校验必填字符串字段，空值返回 400。 */
export function requireText(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw createError({ statusCode: 400, statusMessage: `${label} 不能为空` });
  }
  return value.trim();
}

/** 校验可解析的 ISO 时间字符串，统一为 UTC ISO 格式。 */
export function requireIsoTime(value: unknown): string {
  if (typeof value !== "string") {
    throw createError({ statusCode: 400, statusMessage: "时间格式无效" });
  }
  const time = Date.parse(value);
  if (!Number.isFinite(time)) {
    throw createError({ statusCode: 400, statusMessage: "时间格式无效" });
  }
  return new Date(time).toISOString();
}
