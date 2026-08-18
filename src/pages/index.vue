<script setup lang="ts">
import { onMounted, ref } from "vue";

const health = ref("checking…");

onMounted(async () => {
  try {
    const res = await fetch("/api/health");
    health.value = res.ok ? JSON.stringify(await res.json()) : `HTTP ${res.status}`;
  } catch (error) {
    health.value = `fetch error: ${String(error)}`;
  }
});
</script>

<template>
  <div class="min-h-screen bg-gray-50 p-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-xl font-bold text-gray-800">喂时</h1>
        <p class="mt-1 text-sm text-gray-500">喂养记录 · 全栈冒烟页</p>
      </div>
      <router-link to="/settings" class="text-sm text-blue-600">设置</router-link>
    </div>

    <div class="mt-6 flex items-center gap-4">
      <div class="i-local-bottle text-4xl text-blue-600" aria-hidden="true" />
      <div class="i-mdi-baby-bottle-outline text-4xl text-blue-600" aria-hidden="true" />
    </div>

    <var-button type="primary" class="mt-6" @click="health = 'button ok'"> Varlet 按钮 </var-button>

    <p class="mt-4 text-xs text-gray-400">/api/health → {{ health }}</p>
  </div>
</template>
