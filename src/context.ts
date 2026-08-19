import { reactive } from "vue";
import { fetchBabies, getJson } from "./api";
import {
  clearCurrentBabyId,
  clearSession,
  loadCurrentBabyId,
  loadSession,
  saveCurrentBabyId,
  saveSession,
  type Session,
} from "./stores/session";
import type { DictionaryItem, HouseholdSettings } from "./types/record";

export interface DictionaryShape {
  amount: DictionaryItem[];
  shape: DictionaryItem[];
  color: DictionaryItem[];
}

const EMPTY_SETTINGS: HouseholdSettings = { milkDefaultMl: 0, waterDefaultMl: 0, quickNotes: [] };

/**
 * 家庭上下文：当前家庭、宝宝列表、当前宝宝、设置与护理字典的唯一入口。
 * 三页共享同一份状态，加载/回退/持久化只在这里实现一次。
 */
export const context = reactive({
  session: loadSession() as Session | null,
  babies: [] as { id: string; name: string }[],
  currentBabyId: loadCurrentBabyId(),
  /** 家庭数据是否已从服务端加载完成（加载完成前默认值不应可交互）。 */
  loaded: false,
  settings: { ...EMPTY_SETTINGS },
  dictionary: {
    amount: [] as DictionaryItem[],
    shape: [] as DictionaryItem[],
    color: [] as DictionaryItem[],
  },
});

/** 返回应选中的宝宝：已存 id 仍存在则沿用，否则回退到第一个；无宝宝返回 null。 */
export function syncCurrentBabyId(
  babies: { id: string; name: string }[],
  stored: string | null,
): string | null {
  if (babies.some((baby) => baby.id === stored)) return stored;
  return babies[0]?.id ?? null;
}

/** 并行加载宝宝、设置与护理字典，并同步当前宝宝选择。 */
export async function loadContext(): Promise<void> {
  const session = context.session;
  if (!session) return;
  const [babies, settingsRes, dictionaryRes] = await Promise.all([
    fetchBabies(session.householdId),
    getJson<{ settings: HouseholdSettings }>(`/api/settings?householdId=${session.householdId}`),
    getJson<{ dictionary: DictionaryShape }>(`/api/dictionary?householdId=${session.householdId}`),
  ]);
  context.babies = babies;
  context.settings = settingsRes.settings;
  context.dictionary = dictionaryRes.dictionary;
  const next = syncCurrentBabyId(context.babies, context.currentBabyId);
  context.currentBabyId = next;
  if (next) saveCurrentBabyId(next);
  context.loaded = true;
}

/** 切换当前宝宝并持久化选择。 */
export function switchBaby(id: string): void {
  context.currentBabyId = id;
  saveCurrentBabyId(id);
}

/** 创建/加入家庭后落盘新会话并清空宝宝选择。 */
export function applySession(next: Session): void {
  saveSession(next);
  context.session = next;
  context.currentBabyId = null;
  context.loaded = false;
  clearCurrentBabyId();
}

/** 退出登录：清空会话与宝宝选择。 */
export function resetContext(): void {
  clearSession();
  clearCurrentBabyId();
  context.session = null;
  context.currentBabyId = null;
  context.babies = [];
  context.loaded = false;
  context.settings = { ...EMPTY_SETTINGS };
  context.dictionary = { amount: [], shape: [], color: [] };
}
