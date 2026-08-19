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

type Validatable = { validate: () => Promise<boolean> };
const createForm = ref<Validatable | null>(null);
const joinForm = ref<Validatable | null>(null);
const babyForm = ref<Validatable | null>(null);
const noteForm = ref<Validatable | null>(null);
const defaultsForm = ref<Validatable | null>(null);
const dictionaryForms = ref<Record<string, Validatable | null>>({
  amount: null,
  shape: null,
  color: null,
});

function requiredRule(label: string): (value: string) => string | true {
  return (value: string) => (value.trim() ? true : `${label}不能为空`);
}
const formNameRules = [requiredRule("家庭名称")];
const nicknameRules = [requiredRule("昵称")];
const joinCodeRules = [requiredRule("邀请码")];
const babyNameRules = [requiredRule("宝宝昵称")];
const noteRules = [requiredRule("备注内容")];
const dictionaryLabelRules = [requiredRule("选项名称")];
const nonNegativeRule = (value: number) => (value >= 0 ? true : "不能小于 0");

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

async function submitCreateHousehold(): Promise<void> {
  if (!(await createForm.value?.validate())) return;
  await createHousehold();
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

async function submitJoinHousehold(): Promise<void> {
  if (!(await joinForm.value?.validate())) return;
  await joinHousehold();
}

async function addBaby(): Promise<void> {
  if (!session.value) return;
  await run(async () => {
    const data = await sendJson<{ baby: Baby }>("/api/babies", {
      householdId: session.value!.householdId,
      name: babyName.value,
    });
    const wasEmpty = babies.value.length === 0 || !currentBabyId.value;
    babies.value.push(data.baby);
    if (wasEmpty) {
      currentBabyId.value = data.baby.id;
      saveCurrentBabyId(data.baby.id);
    }
    babyName.value = "";
  });
}

async function submitAddBaby(): Promise<void> {
  if (!(await babyForm.value?.validate())) return;
  await addBaby();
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

async function submitSaveDefaults(): Promise<void> {
  if (!(await defaultsForm.value?.validate())) return;
  await saveDefaults();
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

async function submitAddQuickNote(): Promise<void> {
  if (!(await noteForm.value?.validate())) return;
  await addQuickNote();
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

function setDictionaryForm(kind: string): (el: unknown) => void {
  return (el: unknown) => {
    dictionaryForms.value[kind] = el as Validatable | null;
  };
}

async function submitAddDictionaryItem(kind: string): Promise<void> {
  if (!(await dictionaryForms.value[kind]?.validate())) return;
  await addDictionaryItem(kind);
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
  <div class="page mx-auto w-full max-w-lg pb-8 md:max-w-2xl">
    <var-app-bar type="surface" border>
      <template #left>
        <var-button text size="small" @click="$router.push('/')">← 返回</var-button>
      </template>
      <template #default>家庭设置</template>
      <template #right>
        <ThemeToggle />
      </template>
    </var-app-bar>

    <var-alert v-if="error" type="danger" :message="error" class="mx-4 mt-3" />

    <template v-if="!session">
      <var-card class="mx-4 mt-4 p-4">
        <h2 class="font-semibold">创建家庭</h2>
        <var-form ref="createForm" class="mt-3">
          <var-input
            v-model="formName"
            placeholder="家庭名称（如：团团家）"
            :rules="formNameRules"
          />
          <var-input
            v-model="formNickname"
            placeholder="你的昵称（如：妈妈）"
            :rules="nicknameRules"
            class="mt-3"
          />
          <var-button
            type="primary"
            block
            :loading="busy"
            class="mt-4"
            @click="submitCreateHousehold"
          >
            创建
          </var-button>
        </var-form>
      </var-card>

      <var-card class="mx-4 mt-4 p-4">
        <h2 class="font-semibold">加入家庭</h2>
        <var-form ref="joinForm" class="mt-3">
          <var-input v-model="joinCode" placeholder="邀请码" :rules="joinCodeRules" />
          <var-input
            v-model="joinNickname"
            placeholder="你的昵称"
            :rules="nicknameRules"
            class="mt-3"
          />
          <var-button
            type="primary"
            block
            :loading="busy"
            class="mt-4"
            @click="submitJoinHousehold"
          >
            加入
          </var-button>
        </var-form>
      </var-card>
    </template>

    <template v-else>
      <var-card class="mx-4 mt-4 p-4">
        <h2 class="font-semibold">{{ session.householdName }}</h2>
        <p class="mt-2 text-sm text-[var(--color-text-disabled)]">
          邀请码：<span class="font-mono font-semibold">{{ session.inviteCode }}</span>
        </p>
        <p class="mt-1 text-sm text-[var(--color-text-disabled)]">
          当前照护者：{{ session.nickname }}
        </p>
        <div class="mt-3 flex gap-2">
          <var-button size="small" @click="copyInviteCode">复制邀请码</var-button>
          <var-button size="small" text @click="logout">退出</var-button>
        </div>
      </var-card>

      <var-card class="mx-4 mt-4">
        <div class="p-4 pb-0">
          <h2 class="font-semibold">宝宝</h2>
        </div>
        <var-cell
          v-for="baby in babies"
          :key="baby.id"
          :title="baby.name"
          :class="currentBabyId === baby.id ? 'text-primary' : ''"
        >
          <template #extra>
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
          </template>
        </var-cell>
        <div class="p-4">
          <var-form ref="babyForm" class="flex gap-2">
            <var-input
              v-model="babyName"
              placeholder="宝宝昵称"
              :rules="babyNameRules"
              class="flex-1"
            />
            <var-button type="primary" :loading="busy" @click="submitAddBaby">添加</var-button>
          </var-form>
        </div>
      </var-card>

      <var-card class="mx-4 mt-4 p-4">
        <h2 class="font-semibold">记录默认值</h2>
        <var-form ref="defaultsForm">
          <div class="mt-3 flex items-center justify-between">
            <span class="text-sm">奶粉默认量（ml）</span>
            <var-counter v-model="milkDefaultMl" :min="0" :step="5" :rules="[nonNegativeRule]" />
          </div>
          <div class="mt-3 flex items-center justify-between">
            <span class="text-sm">喝水默认量（ml）</span>
            <var-counter v-model="waterDefaultMl" :min="0" :step="5" :rules="[nonNegativeRule]" />
          </div>
          <var-button type="primary" block :loading="busy" class="mt-4" @click="submitSaveDefaults">
            保存默认值
          </var-button>
        </var-form>
      </var-card>

      <var-card class="mx-4 mt-4 p-4">
        <h2 class="font-semibold">快捷备注</h2>
        <p class="mt-1 text-xs text-[var(--color-text-disabled)]">
          记录界面的快捷区只在有备注时显示
        </p>
        <div v-if="quickNotes.length" class="mt-3 flex flex-wrap gap-2">
          <var-chip v-for="note in quickNotes" :key="note" closeable @close="removeQuickNote(note)">
            {{ note }}
          </var-chip>
        </div>
        <div class="mt-3">
          <var-form ref="noteForm" class="flex gap-2">
            <var-input
              v-model="noteInput"
              placeholder="如：AD 已吃"
              :rules="noteRules"
              class="flex-1"
            />
            <var-button type="primary" :loading="busy" @click="submitAddQuickNote">添加</var-button>
          </var-form>
        </div>
      </var-card>

      <var-card class="mx-4 mt-4 p-4">
        <h2 class="font-semibold">护理字典</h2>
        <div v-for="kind in DICTIONARY_KINDS" :key="kind.key" class="mt-4">
          <div class="text-sm font-medium">{{ kind.label }}</div>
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
          <div class="mt-2">
            <var-form :ref="setDictionaryForm(kind.key)" class="flex gap-2">
              <var-input
                v-model="dictionaryInputs[kind.key]"
                placeholder="新增选项"
                :rules="dictionaryLabelRules"
                class="flex-1"
              />
              <var-button type="primary" :loading="busy" @click="submitAddDictionaryItem(kind.key)">
                添加
              </var-button>
            </var-form>
          </div>
        </div>
      </var-card>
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
