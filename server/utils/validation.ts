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

/** 可选的非负数字（未提供返回 undefined，非法返回 400）。 */
export function optionalNonNegativeNumber(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw createError({ statusCode: 400, statusMessage: `${label} 必须是大于等于 0 的数字` });
  }
  return Math.round(value);
}

/** 可选的字符串数组（去空白、去重、截断到 20 条；非法返回 400）。 */
export function optionalStringArray(value: unknown, label: string): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw createError({ statusCode: 400, statusMessage: `${label} 必须是字符串数组` });
  }
  return [...new Set(value.map((item) => item.trim()).filter(Boolean))].slice(0, 20);
}
