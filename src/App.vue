<script setup lang="ts">
import { Themes } from "@varlet/ui";
import { computed, watch } from "vue";
import { isDark } from "./theme";

const styleVars = computed(() => (isDark.value ? Themes.dark : undefined));

watch(
  isDark,
  (dark) => {
    document.documentElement.classList.toggle("dark", dark);
  },
  { immediate: true },
);
</script>

<template>
  <var-style-provider :style-vars="styleVars">
    <RouterView />
  </var-style-provider>
</template>
