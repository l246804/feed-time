<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { cardIcon, cardLabel, type RecordCard } from "../cards";
import type { RecordData, RecordRow, RecordType } from "../types/record";

const props = defineProps<{
  show: boolean;
  card: RecordCard | null;
  milkDefaultMl: number;
  waterDefaultMl: number;
  quickNotes: string[];
  amounts: string[];
  shapes: string[];
  colors: string[];
  record?: RecordRow | null;
}>();

const emit = defineEmits<{
  (e: "update:show", value: boolean): void;
  (
    e: "submit",
    payload: {
      type: RecordType;
      occurredAt: string;
      data: RecordData;
      recordId?: string;
    },
  ): void;
}>();

function cardFromRecord(record: RecordRow): RecordCard {
  const data = record.data;
  if (record.type === "feed") {
    const key =
      data.breast_min || data.bottle_ml
        ? "breast"
        : data.milk_ml
          ? "milk"
          : data.water_ml
            ? "water"
            : "solid";
    return { key, label: `编辑${cardLabel(key)}`, icon: cardIcon(key), type: "feed" };
  }
  if (record.type === "diaper") {
    const key =
      data.stool_amount && data.urine_amount ? "mixed" : data.stool_amount ? "poo" : "pee";
    return { key, label: `编辑${cardLabel(key)}`, icon: cardIcon(key), type: "diaper" };
  }
  return { key: "temp", label: "编辑体温", icon: cardIcon("temp"), type: "temperature" };
}

const displayCard = computed<RecordCard | null>(() =>
  props.record ? cardFromRecord(props.record) : props.card,
);

const draft = reactive<RecordData>({});
const timeText = ref("");

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

watch(
  [() => props.card, () => props.record],
  ([card, record]) => {
    Object.keys(draft).forEach((key) => {
      delete draft[key];
    });
    if (record) {
      Object.assign(draft, record.data);
      draft.note = typeof record.data.note === "string" ? record.data.note : "";
      timeText.value = toLocalInput(new Date(record.occurredAt));
      return;
    }
    if (!card) return;
    if (card.key === "breast") {
      draft.breast_min = 15;
      draft.bottle_ml = 0;
    }
    if (card.key === "milk") draft.milk_ml = props.milkDefaultMl;
    if (card.key === "water") draft.water_ml = props.waterDefaultMl;
    if (card.key === "solid") draft.solid_count = 1;
    if (card.key === "pee") draft.urine_amount = "中";
    if (card.key === "poo" || card.key === "mixed") {
      draft.stool_amount = "中";
      draft.stool_shape = "软";
      draft.stool_color = "黄";
      if (card.key === "mixed") draft.urine_amount = "中";
    }
    if (card.key === "temp") draft.celsius = 36.8;
    draft.note = "";
    timeText.value = toLocalInput(new Date());
  },
  { immediate: true },
);

function confirm(): void {
  const type = props.record?.type ?? displayCard.value?.type;
  if (!type) return;
  const occurredAt = new Date(timeText.value).toISOString();
  const data = Object.fromEntries(
    Object.entries({ ...draft }).filter(([, value]) => value !== 0 && value !== ""),
  ) as RecordData;
  emit("submit", {
    type,
    occurredAt,
    data,
    recordId: props.record?.id,
  });
}
</script>

<template>
  <var-popup
    :show="show"
    position="bottom"
    :close-on-click-overlay="true"
    @update:show="(value: boolean) => emit('update:show', value)"
  >
    <div v-if="displayCard" class="rounded-t-2xl bg-white p-5 pb-8 dark:bg-gray-800">
      <h3 class="text-base font-semibold text-gray-800 dark:text-gray-100">
        {{ displayCard.icon }} {{ displayCard.label }}
      </h3>
      <p class="mt-1 text-xs text-gray-400 dark:text-gray-500">时间默认当前，可改（补记）</p>

      <div class="mt-3 flex items-center justify-between">
        <span class="text-xs text-gray-500 dark:text-gray-400">时间</span>
        <input
          v-model="timeText"
          type="datetime-local"
          class="rounded border border-gray-200 bg-white px-2 py-1 text-sm text-gray-700 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
        />
      </div>

      <template v-if="displayCard.key === 'breast'">
        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">时长（分钟）</div>
        <var-counter v-model="draft.breast_min" :min="0" :step="5" class="mt-2" />
        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">瓶喂母乳（ml，可选）</div>
        <var-counter v-model="draft.bottle_ml" :min="0" :step="10" class="mt-2" />
      </template>

      <template v-else-if="displayCard.key === 'milk'">
        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          量（ml，默认 {{ milkDefaultMl }}）
        </div>
        <var-counter v-model="draft.milk_ml" :min="0" :step="10" class="mt-2" />
      </template>

      <template v-else-if="displayCard.key === 'water'">
        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          量（ml，默认 {{ waterDefaultMl }}）
        </div>
        <var-counter v-model="draft.water_ml" :min="0" :step="10" class="mt-2" />
      </template>

      <template v-else-if="displayCard.key === 'solid'">
        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">次数</div>
        <var-counter v-model="draft.solid_count" :min="0" :step="1" class="mt-2" />
      </template>

      <template
        v-else-if="
          displayCard.key === 'pee' || displayCard.key === 'poo' || displayCard.key === 'mixed'
        "
      >
        <div v-if="displayCard.key !== 'poo'" class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          小便量
        </div>
        <div v-if="displayCard.key !== 'poo'" class="mt-2 flex flex-wrap gap-2">
          <var-chip
            v-for="option in amounts"
            :key="option"
            :type="draft.urine_amount === option ? 'primary' : 'default'"
            :plain="draft.urine_amount !== option"
            @click="draft.urine_amount = option"
          >
            {{ option }}
          </var-chip>
        </div>

        <div v-if="displayCard.key !== 'pee'" class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          大便量
        </div>
        <div v-if="displayCard.key !== 'pee'" class="mt-2 flex flex-wrap gap-2">
          <var-chip
            v-for="option in amounts"
            :key="option"
            :type="draft.stool_amount === option ? 'primary' : 'default'"
            :plain="draft.stool_amount !== option"
            @click="draft.stool_amount = option"
          >
            {{ option }}
          </var-chip>
        </div>

        <div v-if="displayCard.key !== 'pee'" class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          形状
        </div>
        <div v-if="displayCard.key !== 'pee'" class="mt-2 flex flex-wrap gap-2">
          <var-chip
            v-for="option in shapes"
            :key="option"
            :type="draft.stool_shape === option ? 'primary' : 'default'"
            :plain="draft.stool_shape !== option"
            @click="draft.stool_shape = option"
          >
            {{ option }}
          </var-chip>
        </div>

        <div v-if="displayCard.key !== 'pee'" class="mt-4 text-xs text-gray-500 dark:text-gray-400">
          颜色
        </div>
        <div v-if="displayCard.key !== 'pee'" class="mt-2 flex flex-wrap gap-2">
          <var-chip
            v-for="option in colors"
            :key="option"
            :type="draft.stool_color === option ? 'primary' : 'default'"
            :plain="draft.stool_color !== option"
            @click="draft.stool_color = option"
          >
            {{ option }}
          </var-chip>
        </div>
      </template>

      <template v-else-if="displayCard.key === 'temp'">
        <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">体温（°C）</div>
        <var-counter
          v-model="draft.celsius"
          :min="30"
          :max="45"
          :step="0.1"
          :decimal-length="1"
          class="mt-2"
        />
      </template>

      <div class="mt-4 text-xs text-gray-500 dark:text-gray-400">
        备注<span v-if="quickNotes.length">（快捷备注）</span>
      </div>
      <var-input v-model="draft.note" placeholder="补充说明（可选）" class="mt-2" />
      <div v-if="quickNotes.length" class="mt-2 flex flex-wrap gap-2">
        <var-chip
          v-for="note in quickNotes"
          :key="note"
          :type="draft.note === note ? 'primary' : 'default'"
          :plain="draft.note !== note"
          @click="draft.note = draft.note === note ? '' : note"
        >
          {{ note }}
        </var-chip>
      </div>

      <var-button type="primary" block class="mt-6" @click="confirm">
        {{ props.record ? "保存修改" : "✓ 确认记录" }}
      </var-button>
    </div>
  </var-popup>
</template>
