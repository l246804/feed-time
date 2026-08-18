<script setup lang="ts">
import { onMounted, ref } from "vue";
import {
  clearSession,
  clearCurrentBabyId,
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

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(String(data.statusMessage ?? `HTTP ${res.status}`));
  return data as Record<string, unknown>;
}

async function loadBabies(): Promise<void> {
  if (!session.value) return;
  const res = await fetch(`/api/babies?householdId=${session.value.householdId}`);
  const data = await res.json();
  if (!res.ok) throw new Error(String(data.statusMessage ?? `HTTP ${res.status}`));
  babies.value = data.babies as Baby[];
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
    const data = await post("/api/households", {
      name: formName.value,
      nickname: formNickname.value,
    });
    session.value = {
      householdId: String(data.household.id),
      householdName: String(data.household.name),
      inviteCode: String(data.household.inviteCode),
      caregiverId: String(data.caregiver.id),
      nickname: String(data.caregiver.nickname),
    };
    saveSession(session.value);
    currentBabyId.value = null;
    clearCurrentBabyId();
    formName.value = "";
    formNickname.value = "";
    await loadBabies();
  });
}

async function joinHousehold(): Promise<void> {
  await run(async () => {
    const data = await post("/api/households/join", {
      code: joinCode.value,
      nickname: joinNickname.value,
    });
    session.value = {
      householdId: String(data.household.id),
      householdName: String(data.household.name),
      inviteCode: "",
      caregiverId: String(data.caregiver.id),
      nickname: String(data.caregiver.nickname),
    };
    saveSession(session.value);
    currentBabyId.value = null;
    clearCurrentBabyId();
    joinCode.value = "";
    joinNickname.value = "";
    await loadBabies();
  });
}

async function addBaby(): Promise<void> {
  if (!session.value) return;
  await run(async () => {
    const data = await post("/api/babies", {
      householdId: session.value!.householdId,
      name: babyName.value,
    });
    babies.value.push(data.baby as Baby);
    babyName.value = "";
  });
}

function switchBaby(id: string): void {
  currentBabyId.value = id;
  saveCurrentBabyId(id);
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
    loadBabies().catch(() => {});
  }
});
</script>

<template>
  <div class="mx-auto max-w-md p-6">
    <h1 class="text-xl font-bold">家庭设置</h1>
    <router-link to="/" class="mt-2 inline-block text-sm text-blue-600">← 返回记录页</router-link>

    <p v-if="error" class="mt-4 rounded bg-red-50 p-2 text-sm text-red-600">{{ error }}</p>

    <template v-if="!session">
      <section class="mt-6 rounded-xl border border-gray-200 bg-white p-4">
        <h2 class="font-semibold">创建家庭</h2>
        <var-input v-model="formName" placeholder="家庭名称（如：团团家）" class="mt-3" />
        <var-input v-model="formNickname" placeholder="你的昵称（如：妈妈）" class="mt-3" />
        <var-button type="primary" block :loading="busy" class="mt-4" @click="createHousehold">
          创建
        </var-button>
      </section>

      <section class="mt-4 rounded-xl border border-gray-200 bg-white p-4">
        <h2 class="font-semibold">加入家庭</h2>
        <var-input v-model="joinCode" placeholder="邀请码" class="mt-3" />
        <var-input v-model="joinNickname" placeholder="你的昵称" class="mt-3" />
        <var-button type="primary" block :loading="busy" class="mt-4" @click="joinHousehold">
          加入
        </var-button>
      </section>
    </template>

    <template v-else>
      <section class="mt-6 rounded-xl border border-gray-200 bg-white p-4">
        <h2 class="font-semibold">{{ session.householdName }}</h2>
        <p class="mt-2 text-sm text-gray-500">
          邀请码：<span class="font-mono font-semibold">{{ session.inviteCode }}</span>
        </p>
        <p class="mt-1 text-sm text-gray-500">当前照护者：{{ session.nickname }}</p>
        <div class="mt-3 flex gap-2">
          <var-button size="small" @click="copyInviteCode">复制邀请码</var-button>
          <var-button size="small" text @click="logout">退出</var-button>
        </div>
      </section>

      <section class="mt-4 rounded-xl border border-gray-200 bg-white p-4">
        <h2 class="font-semibold">宝宝</h2>
        <div v-for="baby in babies" :key="baby.id" class="mt-2 flex items-center justify-between">
          <span>{{ baby.name }}</span>
          <var-button
            size="small"
            :type="currentBabyId === baby.id ? 'primary' : 'default'"
            @click="switchBaby(baby.id)"
          >
            切换
          </var-button>
        </div>
        <div class="mt-3 flex gap-2">
          <var-input v-model="babyName" placeholder="宝宝昵称" />
          <var-button type="primary" :loading="busy" @click="addBaby">添加</var-button>
        </div>
      </section>
    </template>
  </div>
</template>
