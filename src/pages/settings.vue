<script setup lang="ts">
import { onMounted, ref } from "vue";
import { fetchBabies, getJson, sendJson, syncCurrentBabyId } from "../api";
import ThemeToggle from "../components/ThemeToggle.vue";
import {
  clearCurrentBabyId,
  clearSession,
  loadCurrentBabyId,
  loadSession,
  saveCurrentBabyId,
  saveSession,
  type Session,
} from "../stores/session";

interface Baby {
  id: string;
  name: string;
}

interface DictionaryItem {
  id: string;
  kind: string;
  label: string;
}

const DICTIONARY_KINDS = [
  { key: "amount", label: "量" },
  { key: "shape", label: "形状" },
  { key: "color", label: "颜色" },
];

const session = ref<Session | null>(loadSession());
const formName = ref("");
const formNickname = ref("");
const joinCode = ref("");
const joinNickname = ref("");
const babyName = ref("");
const babies = ref<Baby[]>([]);
const currentBabyId = ref(loadCurrentBabyId());
const busy = ref(false);
const error = ref("");

const milkDefaultMl = ref(10);
const waterDefaultMl = ref(10);
const quickNotes = ref<string[]>([]);
const noteInput = ref("");
const dictionary = ref<Record<string, DictionaryItem[]>>({ amount: [], shape: [], color: [] });
const dictionaryInputs = ref<Record<string, string>>({ amount: "", shape: "", color: "" });
const deleteBabyTarget = ref<Baby | null>(null);
const deleteBabyShow = ref(false);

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
  const data = await getJson<{
    settings: { milkDefaultMl: number; waterDefaultMl: number; quickNotes: string[] };
  }>(`/api/settings?householdId=${session.value.householdId}`);
  milkDefaultMl.value = data.settings.milkDefaultMl;
  waterDefaultMl.value = data.settings.waterDefaultMl;
  quickNotes.value = data.settings.quickNotes;
}

async function loadDictionary(): Promise<void> {
  if (!session.value) return;
  const data = await getJson<{
    dictionary: { amount: DictionaryItem[]; shape: DictionaryItem[]; color: DictionaryItem[] };
  }>(`/api/dictionary?householdId=${session.value.householdId}`);
  dictionary.value = data.dictionary;
}

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    await action();
  } catch (cause) {
    error.value = String(cause);
  } finally {
    busy.value = false;
  }
}

async function createHousehold(): Promise<void> {
  await run(async () => {
    const data = await sendJson<{
      household: { id: string; name: string; inviteCode: string };
      caregiver: { id: string; nickname: string };
    }>("/api/households", {
      name: formName.value,
      nickname: formNickname.value,
    });
    session.value = {
      householdId: data.household.id,
      householdName: data.household.name,
      inviteCode: data.household.inviteCode,
      caregiverId: data.caregiver.id,
      nickname: data.caregiver.nickname,
    };
    saveSession(session.value);
    currentBabyId.value = null;
    clearCurrentBabyId();
    formName.value = "";
    formNickname.value = "";
    await Promise.all([loadBabies(), loadSettings(), loadDictionary()]);
  });
}

async function joinHousehold(): Promise<void> {
  await run(async () => {
    const data = await sendJson<{
      household: { id: string; name: string };
      caregiver: { id: string; nickname: string };
    }>("/api/households/join", {
      code: joinCode.value,
      nickname: joinNickname.value,
    });
    session.value = {
      householdId: data.household.id,
      householdName: data.household.name,
      inviteCode: "",
      caregiverId: data.caregiver.id,
      nickname: data.caregiver.nickname,
    };
    saveSession(session.value);
    currentBabyId.value = null;
    clearCurrentBabyId();
    joinCode.value = "";
    joinNickname.value = "";
    await Promise.all([loadBabies(), loadSettings(), loadDictionary()]);
  });
}

async function addBaby(): Promise<void> {
  if (!session.value) return;
  await run(async () => {
    const data = await sendJson<{ baby: Baby }>("/api/babies", {
      householdId: session.value!.householdId,
      name: babyName.value,
    });
    babies.value.push(data.baby);
    babyName.value = "";
  });
}

async function saveDefaults(): Promise<void> {
  if (!session.value) return;
  await run(async () => {
    const data = await sendJson<{
      settings: { milkDefaultMl: number; waterDefaultMl: number };
    }>(
      "/api/settings",
      {
        householdId: session.value!.householdId,
        milkDefaultMl: milkDefaultMl.value,
        waterDefaultMl: waterDefaultMl.value,
      },
      "PUT",
    );
    milkDefaultMl.value = data.settings.milkDefaultMl;
    waterDefaultMl.value = data.settings.waterDefaultMl;
  });
}

async function addQuickNote(): Promise<void> {
  if (!session.value) return;
  const note = noteInput.value.trim();
  if (!note) return;
  await run(async () => {
    const next = [...quickNotes.value, note];
    const data = await sendJson<{ settings: { quickNotes: string[] } }>(
      "/api/settings",
      { householdId: session.value!.householdId, quickNotes: next },
      "PUT",
    );
    quickNotes.value = data.settings.quickNotes;
    noteInput.value = "";
  });
}

async function removeQuickNote(note: string): Promise<void> {
  if (!session.value) return;
  await run(async () => {
    const next = quickNotes.value.filter((item) => item !== note);
    const data = await sendJson<{ settings: { quickNotes: string[] } }>(
      "/api/settings",
      { householdId: session.value!.householdId, quickNotes: next },
      "PUT",
    );
    quickNotes.value = data.settings.quickNotes;
  });
}

async function addDictionaryItem(kind: string): Promise<void> {
  if (!session.value) return;
  const label = dictionaryInputs.value[kind]?.trim();
  if (!label) return;
  await run(async () => {
    const data = await sendJson<{ item: DictionaryItem }>("/api/dictionary", {
      householdId: session.value!.householdId,
      kind,
      label,
    });
    dictionary.value[kind].push(data.item);
    dictionaryInputs.value[kind] = "";
  });
}

async function removeDictionaryItem(kind: string, id: string): Promise<void> {
  await run(async () => {
    await sendJson<{ ok: boolean }>(`/api/dictionary/${id}`, undefined, "DELETE");
    dictionary.value[kind] = dictionary.value[kind].filter((item) => item.id !== id);
  });
}

function switchBaby(id: string): void {
  currentBabyId.value = id;
  saveCurrentBabyId(id);
}

function askDeleteBaby(baby: Baby): void {
  deleteBabyTarget.value = baby;
  deleteBabyShow.value = true;
}

async function confirmDeleteBaby(): Promise<void> {
  const target = deleteBabyTarget.value;
  if (!target) return;
  await run(async () => {
    await sendJson<{ ok: boolean }>(`/api/babies/${target.id}`, undefined, "DELETE");
    babies.value = babies.value.filter((baby) => baby.id !== target.id);
    if (currentBabyId.value === target.id) {
      const next = babies.value[0]?.id ?? null;
      currentBabyId.value = next;
      if (next) {
        saveCurrentBabyId(next);
      } else {
        clearCurrentBabyId();
      }
    }
    deleteBabyShow.value = false;
    deleteBabyTarget.value = null;
  });
}

function logout(): void {
  clearSession();
  clearCurrentBabyId();
  currentBabyId.value = null;
  session.value = null;
  babies.value = [];
}

function copyInviteCode(): void {
  if (!session.value) return;
  void navigator.clipboard?.writeText(session.value.inviteCode);
}

onMounted(() => {
  if (session.value) {
    Promise.all([loadBabies(), loadSettings(), loadDictionary()]).catch(() => {});
  }
});
</script>

<template>
  <div class="mx-auto w-full max-w-lg p-6 md:max-w-2xl">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-bold text-gray-800 dark:text-gray-100">家庭设置</h1>
      <ThemeToggle />
    </div>
    <router-link to="/" class="mt-2 inline-block text-sm text-blue-600 dark:text-blue-400">
      ← 返回记录页
    </router-link>

    <p
      v-if="error"
      class="mt-4 rounded bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-400"
    >
      {{ error }}
    </p>

    <template v-if="!session">
      <section
        class="mt-6 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">创建家庭</h2>
        <var-input v-model="formName" placeholder="家庭名称（如：团团家）" class="mt-3" />
        <var-input v-model="formNickname" placeholder="你的昵称（如：妈妈）" class="mt-3" />
        <var-button type="primary" block :loading="busy" class="mt-4" @click="createHousehold">
          创建
        </var-button>
      </section>

      <section
        class="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">加入家庭</h2>
        <var-input v-model="joinCode" placeholder="邀请码" class="mt-3" />
        <var-input v-model="joinNickname" placeholder="你的昵称" class="mt-3" />
        <var-button type="primary" block :loading="busy" class="mt-4" @click="joinHousehold">
          加入
        </var-button>
      </section>
    </template>

    <template v-else>
      <section
        class="mt-6 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">{{ session.householdName }}</h2>
        <p class="mt-2 text-sm text-gray-500 dark:text-gray-400">
          邀请码：<span class="font-mono font-semibold">{{ session.inviteCode }}</span>
        </p>
        <p class="mt-1 text-sm text-gray-500 dark:text-gray-400">
          当前照护者：{{ session.nickname }}
        </p>
        <div class="mt-3 flex gap-2">
          <var-button size="small" @click="copyInviteCode">复制邀请码</var-button>
          <var-button size="small" text @click="logout">退出</var-button>
        </div>
      </section>

      <section
        class="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">宝宝</h2>
        <div v-for="baby in babies" :key="baby.id" class="mt-2 flex items-center justify-between">
          <span class="text-gray-700 dark:text-gray-200">{{ baby.name }}</span>
          <div class="flex gap-2">
            <var-button
              size="small"
              :type="currentBabyId === baby.id ? 'primary' : 'default'"
              @click="switchBaby(baby.id)"
            >
              切换
            </var-button>
            <var-button size="small" type="danger" text @click="askDeleteBaby(baby)">
              删除
            </var-button>
          </div>
        </div>
        <div class="mt-3 flex gap-2">
          <var-input v-model="babyName" placeholder="宝宝昵称" />
          <var-button type="primary" :loading="busy" @click="addBaby">添加</var-button>
        </div>
      </section>

      <section
        class="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">记录默认值</h2>
        <div class="mt-3 flex items-center justify-between">
          <span class="text-sm text-gray-600 dark:text-gray-300">奶粉默认量（ml）</span>
          <var-counter v-model="milkDefaultMl" :min="0" :step="5" />
        </div>
        <div class="mt-3 flex items-center justify-between">
          <span class="text-sm text-gray-600 dark:text-gray-300">喝水默认量（ml）</span>
          <var-counter v-model="waterDefaultMl" :min="0" :step="5" />
        </div>
        <var-button type="primary" block :loading="busy" class="mt-4" @click="saveDefaults">
          保存默认值
        </var-button>
      </section>

      <section
        class="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">快捷备注</h2>
        <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">
          记录界面的快捷区只在有备注时显示
        </p>
        <div v-if="quickNotes.length" class="mt-3 flex flex-wrap gap-2">
          <var-chip v-for="note in quickNotes" :key="note" closeable @close="removeQuickNote(note)">
            {{ note }}
          </var-chip>
        </div>
        <div class="mt-3 flex gap-2">
          <var-input v-model="noteInput" placeholder="如：AD 已吃" />
          <var-button type="primary" :loading="busy" @click="addQuickNote">添加</var-button>
        </div>
      </section>

      <section
        class="mt-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
      >
        <h2 class="font-semibold text-gray-800 dark:text-gray-100">护理字典</h2>
        <div v-for="kind in DICTIONARY_KINDS" :key="kind.key" class="mt-4">
          <div class="text-sm font-medium text-gray-700 dark:text-gray-200">{{ kind.label }}</div>
          <div v-if="dictionary[kind.key].length" class="mt-2 flex flex-wrap gap-2">
            <var-chip
              v-for="item in dictionary[kind.key]"
              :key="item.id"
              closeable
              @close="removeDictionaryItem(kind.key, item.id)"
            >
              {{ item.label }}
            </var-chip>
          </div>
          <div class="mt-2 flex gap-2">
            <var-input v-model="dictionaryInputs[kind.key]" placeholder="新增选项" />
            <var-button type="primary" :loading="busy" @click="addDictionaryItem(kind.key)">
              添加
            </var-button>
          </div>
        </div>
      </section>
    </template>

    <var-dialog
      v-model:show="deleteBabyShow"
      title="删除宝宝"
      :message="`确定删除「${deleteBabyTarget?.name ?? ''}」？已有记录的宝宝无法删除。`"
      :confirm-button-text="'删除'"
      :cancel-button-text="'取消'"
      @confirm="confirmDeleteBaby"
    />
  </div>
</template>
