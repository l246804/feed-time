import { cardIcon, cardLabel, type RecordCard } from "./cards";
import type { RecordRow, RecordType } from "./types/record";

/** 把一条喂养记录翻译成时间线上的中文摘要。 */
export function summarizeRecord(record: RecordRow): string {
  const data = record.data;
  if (record.type === "feed") {
    const parts: string[] = [];
    if (data.breast_min) parts.push(`亲喂 ${data.breast_min} 分钟`);
    if (data.bottle_ml) parts.push(`瓶喂母乳 ${data.bottle_ml} ml`);
    if (data.milk_ml) parts.push(`奶粉 ${data.milk_ml} ml`);
    if (data.water_ml) parts.push(`水 ${data.water_ml} ml`);
    if (data.solid_count) parts.push(`辅食 ${data.solid_count} 次`);
    return parts.join(" · ") || "喂养";
  }
  if (record.type === "diaper") {
    const parts: string[] = [];
    if (data.urine_amount) parts.push(`小便(${data.urine_amount})`);
    if (data.stool_amount) {
      const shape = data.stool_shape ? `·${data.stool_shape}` : "";
      const color = data.stool_color ? `·${data.stool_color}` : "";
      parts.push(`大便(${data.stool_amount}${shape}${color})`);
    }
    return parts.join(" + ") || "尿布";
  }
  return `体温 ${data.celsius}°C`;
}

/** 时间线/详情里的记录图标。 */
export function recordIcon(record: RecordRow): string {
  if (record.type === "feed") return "🍼";
  if (record.type === "diaper") return record.data.stool_amount ? "🟤" : "💦";
  return "🌡️";
}

/** 记录类型的中文名。 */
export function recordTypeLabel(type: RecordType): string {
  if (type === "feed") return "喂养";
  if (type === "diaper") return "尿布";
  return "体温";
}

/** 编辑回填时把一条记录归属到对应的快捷卡片。 */
export function cardFromRecord(record: RecordRow): RecordCard {
  const data = record.data;
  if (record.type === "feed") {
    const key =
      data.breast_min || data.bottle_ml
        ? "breast"
        : data.milk_ml
          ? "milk"
          : data.water_ml
            ? "water"
            : "solid";
    return { key, label: `编辑${cardLabel(key)}`, icon: cardIcon(key), type: "feed" };
  }
  if (record.type === "diaper") {
    const key =
      data.stool_amount && data.urine_amount ? "mixed" : data.stool_amount ? "poo" : "pee";
    return { key, label: `编辑${cardLabel(key)}`, icon: cardIcon(key), type: "diaper" };
  }
  return { key: "temp", label: "编辑体温", icon: cardIcon("temp"), type: "temperature" };
}

/** ISO 时间 → 本地 HH:mm。 */
export function formatTime(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** ISO 时间 → 本地 MM-DD HH:mm。 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
