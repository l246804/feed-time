import type { RecordType } from "./types/record";

export interface RecordCard {
  key: string;
  label: string;
  icon: string;
  type: RecordType;
}

export const RECORD_CARDS: RecordCard[] = [
  { key: "breast", label: "母乳亲喂", icon: "🍼", type: "feed" },
  { key: "milk", label: "奶粉", icon: "🥛", type: "feed" },
  { key: "water", label: "喝水", icon: "💧", type: "feed" },
  { key: "solid", label: "辅食", icon: "🍚", type: "feed" },
  { key: "pee", label: "小便", icon: "💦", type: "diaper" },
  { key: "poo", label: "大便", icon: "🟤", type: "diaper" },
  { key: "mixed", label: "混合尿布", icon: "🚼", type: "diaper" },
  { key: "temp", label: "体温", icon: "🌡️", type: "temperature" },
];

export function cardLabel(key: string): string {
  return RECORD_CARDS.find((card) => card.key === key)?.label ?? key;
}

export function cardIcon(key: string): string {
  return RECORD_CARDS.find((card) => card.key === key)?.icon ?? "";
}
