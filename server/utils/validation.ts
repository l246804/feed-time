import { createError } from "h3";

export function requireText(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}不能为空` });
  }
  return value.trim();
}

export function optionalText(value: unknown, label: string): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requireText(value, label);
}

export function requireIsoTime(value: unknown, label = "时间"): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw createError({ statusCode: 400, statusMessage: `${label}格式无效` });
  }
  return new Date(value).toISOString();
}

export function optionalIsoTime(value: unknown, label = "时间"): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requireIsoTime(value, label);
}

export function requireNonNegativeNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须是大于等于 0 的数字` });
  }
  return value;
}

export function optionalNonNegativeNumber(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return requireNonNegativeNumber(value, label);
}

export function requirePositiveInteger(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须是正整数` });
  }
  return value;
}

export function requireNonNegativeInteger(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw createError({ statusCode: 400, statusMessage: `${label}必须是大于等于 0 的整数` });
  }
  return value;
}

export function optionalBoolean(value: unknown, label: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") {
    throw createError({ statusCode: 400, statusMessage: `${label}必须是布尔值` });
  }
  return value;
}

export function asBody(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw createError({ statusCode: 400, statusMessage: "请求体格式无效" });
  }
  return value as Record<string, unknown>;
}

export function throwNotFound(message: string): never {
  throw createError({ statusCode: 404, statusMessage: message });
}

export function throwConflict(message: string, data?: unknown): never {
  throw createError({ statusCode: 409, statusMessage: message, data });
}
