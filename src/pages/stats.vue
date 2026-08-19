<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { fetchBabies, getJson, syncCurrentBabyId } from "../api";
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

async function loadBabies(): Promise<void> {
  if (!session.value) return;
  babies.value = await fetchBabies(session.value.householdId);
  const next = syncCurrentBabyId(babies.value, currentBabyId.value);
  if (next !== currentBabyId.value) {
    currentBabyId.value = next;
    if (next) saveCurrentBabyId(next);
  }
}

async function loadStats(): Promise<void> {
  if (!currentBabyId.value) return;
  const data = await getJson<{
    stats: StatsBucket[];
    recentTemperatures: StatsResult["recentTemperatures"];
  }>(`/api/stats?babyId=${currentBabyId.value}&granularity=${granularity.value}`);
  stats.value = data.stats;
  temperatures.value = data.recentTemperatures;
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
  <div class="page pb-8">
    <var-app-bar type="surface" border>
      <template #left>
        <var-button text size="small" @click="$router.push('/')">← 返回</var-button>
      </template>
      <template #default>统计</template>
      <template #right>
        <div class="flex items-center gap-2">
          <div v-if="babies.length > 0" class="w-28">
            <var-select
              :model-value="currentBabyId ?? undefined"
              :options="babies"
              label-key="name"
              value-key="id"
              size="small"
              variant="outlined"
              @update:model-value="switchBaby"
            />
          </div>
          <ThemeToggle />
        </div>
      </template>
    </var-app-bar>

    <var-alert v-if="error" type="danger" :message="error" class="mx-4 mt-3" />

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

      <div v-if="loading" class="mt-6 flex justify-center">
        <var-loading description="加载中…" />
      </div>
      <var-result v-else-if="!latest" type="info" title="还没有统计数据" class="mt-4" />

      <template v-else>
        <div class="mt-4 grid grid-cols-3 gap-2 md:grid-cols-6">
          <var-paper class="p-3 text-center" :elevation="false">
            <div class="text-lg font-bold text-blue-600">
              {{ latest.milkMl + latest.waterMl + latest.bottleMl }}
            </div>
            <div class="mt-1 text-xs text-[var(--color-text-disabled)]">奶量 ml</div>
          </var-paper>
          <var-paper class="p-3 text-center" :elevation="false">
            <div class="text-lg font-bold text-amber-500">{{ latest.breastMin }}</div>
            <div class="mt-1 text-xs text-[var(--color-text-disabled)]">亲喂 分钟</div>
          </var-paper>
          <var-paper class="p-3 text-center" :elevation="false">
            <div class="text-lg font-bold">{{ latest.feedCount }}</div>
            <div class="mt-1 text-xs text-[var(--color-text-disabled)]">喂养次数</div>
          </var-paper>
          <var-paper class="p-3 text-center" :elevation="false">
            <div class="text-lg font-bold">
              {{ latest.avgIntervalMinutes ?? "—" }}
            </div>
            <div class="mt-1 text-xs text-[var(--color-text-disabled)]">平均间隔 分</div>
          </var-paper>
          <var-paper class="p-3 text-center" :elevation="false">
            <div class="text-lg font-bold">{{ latest.diaperCount }}</div>
            <div class="mt-1 text-xs text-[var(--color-text-disabled)]">尿布次数</div>
          </var-paper>
          <var-paper class="p-3 text-center" :elevation="false">
            <div class="text-lg font-bold">{{ latest.stoolCount }}</div>
            <div class="mt-1 text-xs text-[var(--color-text-disabled)]">大便次数</div>
          </var-paper>
        </div>

        <var-paper class="mt-4 p-3" :elevation="false">
          <div ref="chartEl" class="h-64 w-full" />
        </var-paper>

        <var-paper class="mt-4" :elevation="false">
          <div class="px-3 pt-3 text-sm font-semibold">最近体温</div>
          <div
            v-if="temperatures.length === 0"
            class="px-3 pb-3 text-xs text-[var(--color-text-disabled)]"
          >
            暂无
          </div>
          <var-cell
            v-for="item in temperatures"
            :key="item.occurredAt"
            :title="new Date(item.occurredAt).toLocaleString()"
            :extra="`${item.celsius}°C`"
          />
        </var-paper>
      </template>
    </main>
  </div>
</template>
