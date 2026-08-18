import { createError } from "h3";

/** 校验必填字符串字段，空值返回 400。 */
export function requireText(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw createError({ statusCode: 400, statusMessage: `${label} 不能为空` });
  }
  return value.trim();
}
