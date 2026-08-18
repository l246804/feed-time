<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import ThemeToggle from "../components/ThemeToggle.vue";
import { loadCurrentBabyId, loadSession, saveCurrentBabyId, type Session } from "../stores/session";
import { isDark } from "../theme";
import type { StatsBucket, StatsResult } from "../types/record";

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const session = ref<Session | null>(loadSession());
const babies = ref<{ id: string; name: string }[]>([]);
const currentBabyId = ref(loadCurrentBabyId());
const granularity = ref<"day" | "week">("day");
const stats = ref<StatsBucket[]>([]);
const temperatures = ref<StatsResult["recentTemperatures"]>([]);
const error = ref("");
const loading = ref(false);

const chartEl = ref<HTMLDivElement | null>(null);
let chart: echarts.ECharts | null = null;

const latest = computed(() => stats.value[stats.value.length - 1] ?? null);

async function getJson(path: string): Promise<Record<string, any>> {
  const res = await fetch(path);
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

async function loadStats(): Promise<void> {
  if (!currentBabyId.value) return;
  const data = await getJson(
    `/api/stats?babyId=${currentBabyId.value}&granularity=${granularity.value}`,
  );
  stats.value = data.stats as StatsBucket[];
  temperatures.value = data.recentTemperatures as StatsResult["recentTemperatures"];
  await nextTick();
  renderChart();
}

function renderChart(): void {
  if (!chartEl.value) return;
  if (!chart) {
    chart = echarts.init(chartEl.value, isDark.value ? "dark" : undefined);
  }
  chart.setOption({
    tooltip: { trigger: "axis" },
    grid: { left: 44, right: 16, top: 28, bottom: 28 },
    xAxis: { type: "category", data: stats.value.map((item) => item.bucket.slice(5)) },
    yAxis: { type: "value" },
    series: [
      {
        name: "奶量(ml)",
        type: "bar",
        data: stats.value.map((item) => item.milkMl + item.waterMl + item.bottleMl),
        itemStyle: { color: "#4f7cff" },
      },
      {
        name: "亲喂(分钟)",
        type: "bar",
        data: stats.value.map((item) => item.breastMin),
        itemStyle: { color: "#ffb84d" },
      },
    ],
  });
}

async function syncChartTheme(): Promise<void> {
  if (!chart || !chartEl.value) return;
  chart.dispose();
  chart = null;
  await nextTick();
  renderChart();
}

watch(isDark, syncChartTheme);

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

function switchBaby(id: string): void {
  currentBabyId.value = id;
  saveCurrentBabyId(id);
  run(loadStats);
}

function switchGranularity(value: "day" | "week"): void {
  granularity.value = value;
  run(loadStats);
}

onMounted(() => {
  if (session.value) {
    run(async () => {
      await loadBabies();
      await loadStats();
    });
  }
});

onBeforeUnmount(() => {
  chart?.dispose();
  chart = null;
});
</script>

<template>
  <div class="min-h-screen bg-gray-50 pb-8 dark:bg-gray-900">
    <header
      class="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 dark:border-gray-700 dark:bg-gray-800"
    >
      <div>
        <router-link to="/" class="text-sm text-blue-600 dark:text-blue-400">← 返回</router-link>
        <h1 class="mt-1 text-lg font-bold text-gray-800 dark:text-gray-100">统计</h1>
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
      </div>
    </header>

    <p
      v-if="error"
      class="mx-4 mt-3 rounded bg-red-50 p-2 text-sm text-red-600 dark:bg-red-950/50 dark:text-red-400"
    >
      {{ error }}
    </p>

    <main v-if="session" class="mx-auto max-w-3xl px-4">
      <div class="mt-4 flex gap-2">
        <var-chip
          :type="granularity === 'day' ? 'primary' : 'default'"
          :plain="granularity !== 'day'"
          @click="switchGranularity('day')"
        >
          按天
        </var-chip>
        <var-chip
          :type="granularity === 'week' ? 'primary' : 'default'"
          :plain="granularity !== 'week'"
          @click="switchGranularity('week')"
        >
          按周
        </var-chip>
      </div>

      <div v-if="loading" class="mt-6 text-center text-sm text-gray-400">加载中…</div>
      <div v-else-if="!latest" class="mt-6 text-center text-sm text-gray-400">还没有统计数据</div>

      <template v-else>
        <div class="mt-4 grid grid-cols-3 gap-2">
          <div class="rounded-xl bg-white p-3 text-center dark:bg-gray-800">
            <div class="text-lg font-bold text-blue-600 dark:text-blue-400">
              {{ latest.milkMl + latest.waterMl + latest.bottleMl }}
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">奶量 ml</div>
          </div>
          <div class="rounded-xl bg-white p-3 text-center dark:bg-gray-800">
            <div class="text-lg font-bold text-amber-500">{{ latest.breastMin }}</div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">亲喂 分钟</div>
          </div>
          <div class="rounded-xl bg-white p-3 text-center dark:bg-gray-800">
            <div class="text-lg font-bold text-gray-700 dark:text-gray-200">
              {{ latest.feedCount }}
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">喂养次数</div>
          </div>
          <div class="rounded-xl bg-white p-3 text-center dark:bg-gray-800">
            <div class="text-lg font-bold text-gray-700 dark:text-gray-200">
              {{ latest.avgIntervalMinutes ?? "—" }}
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">平均间隔 分</div>
          </div>
          <div class="rounded-xl bg-white p-3 text-center dark:bg-gray-800">
            <div class="text-lg font-bold text-gray-700 dark:text-gray-200">
              {{ latest.diaperCount }}
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">尿布次数</div>
          </div>
          <div class="rounded-xl bg-white p-3 text-center dark:bg-gray-800">
            <div class="text-lg font-bold text-gray-700 dark:text-gray-200">
              {{ latest.stoolCount }}
            </div>
            <div class="mt-1 text-xs text-gray-500 dark:text-gray-400">大便次数</div>
          </div>
        </div>

        <div class="mt-4 rounded-xl bg-white p-3 dark:bg-gray-800">
          <div ref="chartEl" class="h-64 w-full" />
        </div>

        <div class="mt-4 rounded-xl bg-white p-3 dark:bg-gray-800">
          <div class="text-sm font-semibold text-gray-700 dark:text-gray-200">最近体温</div>
          <div v-if="temperatures.length === 0" class="mt-2 text-xs text-gray-400">暂无</div>
          <div
            v-for="item in temperatures"
            :key="item.occurredAt"
            class="mt-2 flex items-center justify-between text-sm"
          >
            <span class="text-gray-600 dark:text-gray-300">{{
              new Date(item.occurredAt).toLocaleString()
            }}</span>
            <span class="font-semibold text-gray-800 dark:text-gray-100">{{ item.celsius }}°C</span>
          </div>
        </div>
      </template>
    </main>
  </div>
</template>
