import { computed, ref } from "vue";

export type ThemeMode = "light" | "dark" | "system";

const THEME_KEY = "feedtime.theme";
const NEXT_MODE: Record<ThemeMode, ThemeMode> = { light: "dark", dark: "system", system: "light" };

function readMode(): ThemeMode {
  const raw = localStorage.getItem(THEME_KEY);
  return raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
}

const media = window.matchMedia("(prefers-color-scheme: dark)");

export const themeMode = ref<ThemeMode>(readMode());
export const systemDark = ref(media.matches);

media.addEventListener("change", (event) => {
  systemDark.value = event.matches;
});

export const isDark = computed(
  () => themeMode.value === "dark" || (themeMode.value === "system" && systemDark.value),
);

export function cycleThemeMode(): void {
  themeMode.value = NEXT_MODE[themeMode.value];
  localStorage.setItem(THEME_KEY, themeMode.value);
}
