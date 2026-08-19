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
  <var-button round text type="default" :title="title" :aria-label="title" @click="cycleThemeMode">
    <var-icon :name="isDark ? 'weather-night' : 'white-balance-sunny'" />
  </var-button>
</template>
