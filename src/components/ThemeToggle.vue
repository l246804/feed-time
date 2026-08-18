<script setup lang="ts">
import { computed } from "vue";
import { cycleThemeMode, isDark, themeMode } from "../theme";

const title = computed(() => {
  const current =
    themeMode.value === "system" ? "跟随系统" : themeMode.value === "dark" ? "深色" : "浅色";
  return `主题：${current}，点击切换`;
});
</script>

<template>
  <button
    type="button"
    class="flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-white text-base dark:border-gray-600 dark:bg-gray-800"
    :title="title"
    :aria-label="title"
    @click="cycleThemeMode"
  >
    <span v-if="isDark" aria-hidden="true">🌙</span>
    <span v-else aria-hidden="true">☀️</span>
  </button>
</template>
