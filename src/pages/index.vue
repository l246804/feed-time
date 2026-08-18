<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import RecordSheet, { type RecordCard } from "../components/RecordSheet.vue";
import ThemeToggle from "../components/ThemeToggle.vue";
import { loadCurrentBabyId, loadSession, saveCurrentBabyId, type Session } from "../stores/session";
import type {
  HouseholdSettings,
  RecordData,
  RecordRow,
  RecordType,
  RecordVersionRow,
} from "../types/record";

const CARDS: RecordCard[] = [
  { key: "breast", label: "母乳亲喂", icon: "🍼", type: "feed" },
  { key: "milk", label: "奶粉", icon: "🥛", type: "feed" },
  { key: "water", label: "喝水", icon: "💧", type: "feed" },
  { key: "solid", label: "辅食", icon: "🍚", type: "feed" },
  { key: "pee", label: "小便", icon: "💦", type: "diaper" },
  { key: "poo", label: "大便", icon: "🟤", type: "diaper" },
  { key: "mixed", label: "混合尿布", icon: "🚼", type: "diaper" },
  { key: "temp", label: "体温", icon: "🌡️", type: "temperature" },
];

const session = ref<Session | null>(loadSession());
const babies = ref<{ id: string; name: string }[]>([]);
const currentBabyId = ref(loadCurrentBabyId());
const settings = ref<HouseholdSettings>({ milkDefaultMl: 10, waterDefaultMl: 10, quickNotes: [] });
const dictionary = ref<{ amount: string[]; shape: string[]; color: string[] }>({
  amount: ["少", "中", "多", "超多"],
  shape: ["成形", "软", "稀", "水样"],
  color: ["黄", "绿", "棕", "深色", "其他"],
});
const records = ref<RecordRow[]>([]);
const activeCard = ref<RecordCard | null>(null);
const sheetRecord = ref<RecordRow | null>(null);
const sheetShow = ref(false);
const error = ref("");
const loading = ref(false);

const selectedRecord = ref<RecordRow | null>(null);
const versions = ref<RecordVersionRow[]>([]);
const detailShow = ref(false);
const voidShow = ref(false);
const selectedVersionIndex = ref(-1);

const currentBaby = computed(
  () => babies.value.find((baby) => baby.id === currentBabyId.value) ?? null,
);

async function getJson(path: string): Promise<Record<string, any>> {
  const res = await fetch(path);
  const data = await res.json();
  if (!res.ok) throw new Error(String(data.statusMessage ?? `HTTP ${res.status}`));
  return data as Record<string, any>;
}

async function sendJson(
  path: string,
  body: unknown,
  method = "POST",
): Promise<Record<string, any>> {
  const res = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(String(data.statusMessage ?? `HTTP ${res.status}`));
  return data as Record<string, any>;
}

async function loadBabies(): Promise<void> {
  if (!session.value) return;
  const data = await getJson(`/api/babies?householdId=${session.value.householdId}`);
  babies.value = data.babies as { id: string; name: string }[];
  if (babies.value.length > 0 && !babies.value.some((baby) => baby.id === currentBabyId.value)) {
    currentBabyId.value = babies.value[0].id;
    saveCurrentBabyId(currentBabyId.value);
  }
}

async function loadSettings(): Promise<void> {
  if (!session.value) return;
  const data = await getJson(`/api/settings?householdId=${session.value.householdId}`);
  settings.value = data.settings as HouseholdSettings;
}

async function loadDictionary(): Promise<void> {
  if (!session.value) return;
  const data = await getJson(`/api/dictionary?householdId=${session.value.householdId}`);
  dictionary.value = {
    amount: data.dictionary.amount.map((item: { label: string }) => item.label),
    shape: data.dictionary.shape.map((item: { label: string }) => item.label),
    color: data.dictionary.color.map((item: { label: string }) => item.label),
  };
}

async function loadRecords(): Promise<void> {
  if (!currentBabyId.value) return;
  const data = await getJson(`/api/records?babyId=${currentBabyId.value}`);
  records.value = data.records as RecordRow[];
}

async function loadVersions(id: string): Promise<void> {
  const data = await getJson(`/api/records/${id}/versions`);
  versions.value = data.versions as RecordVersionRow[];
}

async function run(action: () => Promise<void>): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    await action();
  } catch (cause) {
    error.value = String(cause);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (session.value) {
    run(async () => {
      await loadBabies();
      await Promise.all([loadSettings(), loadDictionary(), loadRecords()]);
    });
  }
});

function openSheet(card: RecordCard): void {
  sheetRecord.value = null;
  // 克隆以触发 RecordSheet 的 card watch（同一卡片重复打开时重置草稿）
  activeCard.value = { ...card };
  sheetShow.value = true;
}

function openDetail(record: RecordRow): void {
  selectedRecord.value = record;
  selectedVersionIndex.value = -1;
  detailShow.value = true;
  run(() => loadVersions(record.id));
}

function selectVersion(index: number): void {
  selectedVersionIndex.value = index;
}

function editRecord(): void {
  if (!selectedRecord.value) return;
  sheetRecord.value = selectedRecord.value;
  activeCard.value = null;
  detailShow.value = false;
  sheetShow.value = true;
}

async function submitRecord(payload: {
  type: RecordType;
  occurredAt: string;
  data: RecordData;
  recordId?: string;
}): Promise<void> {
  if (!session.value) return;
  await run(async () => {
    let updated: Record<string, any>;
    if (payload.recordId) {
      updated = await sendJson(
        `/api/records/${payload.recordId}`,
        {
          data: payload.data,
          occurredAt: payload.occurredAt,
          changedBy: session.value!.caregiverId,
        },
        "PATCH",
      );
    } else {
      updated = await sendJson("/api/records", {
        babyId: currentBabyId.value,
        caregiverId: session.value!.caregiverId,
        type: payload.type,
        occurredAt: payload.occurredAt,
        data: payload.data,
      });
    }
    sheetShow.value = false;
    sheetRecord.value = null;
    await loadRecords();
    if (payload.recordId && selectedRecord.value?.id === payload.recordId) {
      selectedRecord.value = updated.record as RecordRow;
      detailShow.value = true;
      await loadVersions(payload.recordId);
    }
  });
}

async function confirmVoid(): Promise<void> {
  if (!selectedRecord.value) return;
  await run(async () => {
    const data = await sendJson(`/api/records/${selectedRecord.value!.id}/void`, {
      changedBy: session.value?.caregiverId,
    });
    voidShow.value = false;
    selectedRecord.value = data.record as RecordRow;
    await loadRecords();
    await loadVersions(data.record.id);
  });
}

function switchBaby(id: string): void {
  currentBabyId.value = id;
  saveCurrentBabyId(id);
  run(loadRecords);
}

function summarize(record: RecordRow): string {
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

function typeLabel(type: RecordType): string {
  if (type === "feed") return "喂养";
  if (type === "diaper") return "尿布";
  return "体温";
}

function iconOf(record: RecordRow): string {
  if (record.type === "feed") return "🍼";
  if (record.type === "diaper") return record.data.stool_amount ? "🟤" : "💦";
  return "🌡️";
}

function fmtTime(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function fmtDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
</script>

<template>
  <div class="min-h-screen bg-gray-50 dark:bg-gray-900">
    <header
      class="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800"
    >
      <div class="flex items-center gap-2">
        <div class="i-local-bottle text-2xl text-blue-600" aria-hidden="true" />
        <h1 class="text-lg font-bold text-gray-800 dark:text-gray-100">喂时</h1>
      </div>
      <div class="flex items-center gap-3">
        <select
          v-if="babies.length > 0"
          :value="currentBabyId ?? ''"
          class="rounded-full border border-blue-600 px-3 py-1 text-sm font-semibold text-blue-600 dark:border-blue-400 dark:bg-gray-800 dark:text-blue-400"
          @change="switchBaby(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="baby in babies" :key="baby.id" :value="baby.id">{{ baby.name }}</option>
        </select>
        <ThemeToggle />
        <router-link to="/stats" class="text-sm text-blue-600 dark:text-blue-400">统计</router-link>
        <router-link to="/settings" class="text-sm text-blue-600 dark:text-blue-400"
          >设置</router-link
        >
      </div>
    </header>

    <p
      v-if="error"
      class="mx-4 mt-3 rounded bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-400"
    >
      {{ error }}
    </p>

    <main v-if="session && currentBaby" class="mx-auto w-full max-w-3xl px-4 pb-8">
      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <button
          v-for="card in CARDS"
          :key="card.key"
          class="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 active:scale-95 active:bg-blue-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:active:bg-gray-700"
          @click="openSheet(card)"
        >
          <span class="text-2xl" aria-hidden="true">{{ card.icon }}</span>
          {{ card.label }}
        </button>
      </div>

      <div class="mt-5 text-xs text-gray-400">今天 · 时间线</div>
      <div v-if="loading" class="mt-4 text-center text-sm text-gray-400">加载中…</div>
      <div v-else-if="records.length === 0" class="mt-4 text-center text-sm text-gray-400">
        还没有记录，点上面的卡片开始吧
      </div>
      <button
        v-for="record in records"
        :key="record.id"
        class="mt-2 flex w-full items-start gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left active:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:active:bg-gray-700"
        :class="{ 'opacity-50': record.status === 'voided' }"
        @click="openDetail(record)"
      >
        <div class="w-8 text-center text-xl" aria-hidden="true">{{ iconOf(record) }}</div>
        <div class="min-w-0 flex-1">
          <div
            class="text-sm text-gray-800 dark:text-gray-100"
            :class="{ 'line-through': record.status === 'voided' }"
          >
            {{ summarize(record) }}
            <span v-if="record.data.note" class="ml-1 text-xs text-gray-400"
              >· {{ record.data.note }}</span
            >
            <span
              v-if="record.status === 'voided'"
              class="ml-2 inline-block rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-500 dark:bg-red-950/50 dark:text-red-400"
            >
              已作废
            </span>
          </div>
          <div class="mt-1 text-xs text-gray-400">
            {{ fmtTime(record.occurredAt) }} · {{ record.caregiverNickname ?? "未知" }}
          </div>
        </div>
      </button>
    </main>

    <main v-else class="px-4 py-16 text-center">
      <p class="text-sm text-gray-500 dark:text-gray-300">还没有加入家庭</p>
      <router-link
        to="/settings"
        class="mt-3 inline-block text-sm text-blue-600 dark:text-blue-400"
      >
        去设置页创建或加入家庭
      </router-link>
    </main>

    <var-popup v-model:show="detailShow" position="bottom" :close-on-click-overlay="true">
      <div
        v-if="selectedRecord"
        class="max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white p-5 pb-8 dark:bg-gray-800"
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-gray-800 dark:text-gray-100">
            {{ iconOf(selectedRecord) }} {{ typeLabel(selectedRecord.type) }}记录
          </h3>
          <span
            v-if="selectedRecord.status === 'voided'"
            class="rounded bg-red-50 px-2 py-0.5 text-xs text-red-500 dark:bg-red-950/50 dark:text-red-400"
          >
            已作废
          </span>
        </div>

        <div
          class="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-800 dark:bg-gray-700/60 dark:text-gray-100"
        >
          {{ summarize(selectedRecord) }}
        </div>
        <div class="mt-3 space-y-1 text-xs text-gray-500 dark:text-gray-400">
          <p>时间：{{ fmtDateTime(selectedRecord.occurredAt) }}</p>
          <p>记录人：{{ selectedRecord.caregiverNickname ?? "未知" }}</p>
          <p v-if="selectedRecord.data.note">备注：{{ selectedRecord.data.note }}</p>
          <p>版本：v{{ selectedRecord.version }}</p>
        </div>

        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          历史版本（{{ versions.length }}）
        </div>
        <div class="mt-2 flex flex-wrap gap-2">
          <var-chip
            type="primary"
            :plain="selectedVersionIndex !== -1"
            size="small"
            @click="selectVersion(-1)"
          >
            当前 v{{ selectedRecord.version }}
          </var-chip>
          <var-chip
            v-for="(version, index) in versions"
            :key="version.changedAt"
            size="small"
            :type="selectedVersionIndex === index ? 'primary' : 'default'"
            :plain="selectedVersionIndex !== index"
            @click="selectVersion(index)"
          >
            v{{ index + 1 }}
          </var-chip>
        </div>

        <div
          v-if="selectedVersionIndex === -1"
          class="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-800 dark:bg-gray-700/60 dark:text-gray-100"
        >
          {{ summarize(selectedRecord) }}
        </div>
        <div
          v-else
          class="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-800 dark:bg-gray-700/60 dark:text-gray-100"
        >
          <p>{{ summarize(versions[selectedVersionIndex].snapshot) }}</p>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            修改人：{{ versions[selectedVersionIndex].changedBy }} ·
            {{ fmtDateTime(versions[selectedVersionIndex].changedAt) }}
          </p>
        </div>

        <div class="mt-3 flex gap-2">
          <var-button type="primary" block @click="editRecord">编辑</var-button>
          <var-button
            v-if="selectedRecord.status === 'active'"
            type="danger"
            block
            @click="voidShow = true"
          >
            作废
          </var-button>
        </div>
      </div>
    </var-popup>

    <var-dialog
      v-model:show="voidShow"
      title="作废记录"
      message="作废后该记录仍可见但不可再修改，确定作废？"
      :confirm-button-text="'作废'"
      :cancel-button-text="'取消'"
      @confirm="confirmVoid"
    />

    <RecordSheet
      v-model:show="sheetShow"
      :card="activeCard"
      :record="sheetRecord"
      :milk-default-ml="settings.milkDefaultMl"
      :water-default-ml="settings.waterDefaultMl"
      :quick-notes="settings.quickNotes"
      :amounts="dictionary.amount"
      :shapes="dictionary.shape"
      :colors="dictionary.color"
      @submit="submitRecord"
    />
  </div>
</template>
