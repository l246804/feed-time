<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { fetchBabies, getJson, sendJson, syncCurrentBabyId } from "../api";
import { RECORD_CARDS, type RecordCard } from "../cards";
import RecordSheet from "../components/RecordSheet.vue";
import ThemeToggle from "../components/ThemeToggle.vue";
import { loadCurrentBabyId, loadSession, saveCurrentBabyId, type Session } from "../stores/session";
import type {
  HouseholdSettings,
  RecordData,
  RecordRow,
  RecordType,
  RecordVersionRow,
} from "../types/record";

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

async function loadBabies(): Promise<void> {
  if (!session.value) return;
  babies.value = await fetchBabies(session.value.householdId);
  const next = syncCurrentBabyId(babies.value, currentBabyId.value);
  if (next !== currentBabyId.value) {
    currentBabyId.value = next;
    if (next) saveCurrentBabyId(next);
  }
}

async function loadSettings(): Promise<void> {
  if (!session.value) return;
  const data = await getJson<{ settings: HouseholdSettings }>(
    `/api/settings?householdId=${session.value.householdId}`,
  );
  settings.value = data.settings;
}

async function loadDictionary(): Promise<void> {
  if (!session.value) return;
  const data = await getJson<{
    dictionary: {
      amount: { label: string }[];
      shape: { label: string }[];
      color: { label: string }[];
    };
  }>(`/api/dictionary?householdId=${session.value.householdId}`);
  dictionary.value = {
    amount: data.dictionary.amount.map((item) => item.label),
    shape: data.dictionary.shape.map((item) => item.label),
    color: data.dictionary.color.map((item) => item.label),
  };
}

async function loadRecords(): Promise<void> {
  if (!currentBabyId.value) return;
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const data = await getJson<{ records: RecordRow[] }>(
    `/api/records?babyId=${currentBabyId.value}&from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
  );
  records.value = data.records;
}

async function loadVersions(id: string): Promise<void> {
  const data = await getJson<{ versions: RecordVersionRow[] }>(`/api/records/${id}/versions`);
  versions.value = data.versions;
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
    let updated: { record: RecordRow };
    if (payload.recordId) {
      updated = await sendJson<{ record: RecordRow }>(
        `/api/records/${payload.recordId}`,
        {
          data: payload.data,
          occurredAt: payload.occurredAt,
          changedBy: session.value!.caregiverId,
        },
        "PATCH",
      );
    } else {
      updated = await sendJson<{ record: RecordRow }>("/api/records", {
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
      selectedRecord.value = updated.record;
      detailShow.value = true;
      await loadVersions(payload.recordId);
    }
  });
}

async function confirmVoid(): Promise<void> {
  if (!selectedRecord.value) return;
  await run(async () => {
    const data = await sendJson<{ record: RecordRow }>(
      `/api/records/${selectedRecord.value!.id}/void`,
      {
        changedBy: session.value?.caregiverId,
      },
    );
    voidShow.value = false;
    selectedRecord.value = data.record;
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
      <div
        class="mt-4 flex items-center justify-between rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
      >
        <span class="text-xs text-gray-500 dark:text-gray-400">当前宝宝</span>
        <span
          class="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-600 dark:bg-blue-950/50 dark:text-blue-400"
        >
          {{ currentBaby.name }}
        </span>
      </div>

      <div class="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <button
          v-for="card in RECORD_CARDS"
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
      <template v-if="session">
        <p class="text-sm text-gray-500 dark:text-gray-300">还没有宝宝</p>
        <router-link
          to="/settings"
          class="mt-3 inline-block text-sm text-blue-600 dark:text-blue-400"
        >
          去设置页添加宝宝
        </router-link>
      </template>
      <template v-else>
        <p class="text-sm text-gray-500 dark:text-gray-300">还没有加入家庭</p>
        <router-link
          to="/settings"
          class="mt-3 inline-block text-sm text-blue-600 dark:text-blue-400"
        >
          去设置页创建或加入家庭
        </router-link>
      </template>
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
