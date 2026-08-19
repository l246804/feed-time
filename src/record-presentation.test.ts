import { describe, expect, it } from "vite-plus/test";
import type { RecordRow } from "./types/record";
import {
  cardFromRecord,
  formatDateTime,
  formatTime,
  recordIcon,
  recordTypeLabel,
  summarizeRecord,
} from "./record-presentation";

function record(overrides: Partial<RecordRow>): RecordRow {
  return {
    id: "r1",
    babyId: "b1",
    caregiverId: "c1",
    caregiverNickname: "妈妈",
    type: "feed",
    occurredAt: "2026-08-19T02:05:00.000Z",
    data: {},
    status: "active",
    version: 1,
    updatedAt: "2026-08-19T02:05:00.000Z",
    ...overrides,
  };
}

describe("summarizeRecord", () => {
  it("混合喂养记录逐项列出全部成分", () => {
    const feed = record({
      type: "feed",
      data: {
        breast_min: 10,
        bottle_ml: 80,
        milk_ml: 90,
        water_ml: 20,
        solid_count: 1,
      },
    });
    expect(summarizeRecord(feed)).toBe(
      "亲喂 10 分钟 · 瓶喂母乳 80 ml · 奶粉 90 ml · 水 20 ml · 辅食 1 次",
    );
  });

  it("无成分的喂养记录回退为「喂养」", () => {
    expect(summarizeRecord(record({ type: "feed", data: {} }))).toBe("喂养");
  });

  it("尿布记录列出小便与大便（含形状颜色）", () => {
    const diaper = record({
      type: "diaper",
      data: { urine_amount: "中", stool_amount: "多", stool_shape: "糊", stool_color: "黄" },
    });
    expect(summarizeRecord(diaper)).toBe("小便(中) + 大便(多·糊·黄)");
  });

  it("只有小便的尿布记录不出现大便片段", () => {
    const diaper = record({ type: "diaper", data: { urine_amount: "少" } });
    expect(summarizeRecord(diaper)).toBe("小便(少)");
  });

  it("体温记录显示摄氏度", () => {
    const temp = record({ type: "temperature", data: { celsius: 36.8 } });
    expect(summarizeRecord(temp)).toBe("体温 36.8°C");
  });
});

describe("recordIcon", () => {
  it("按记录类型与大小时选择图标", () => {
    expect(recordIcon(record({ type: "feed" }))).toBe("🍼");
    expect(recordIcon(record({ type: "diaper", data: { stool_amount: "多" } }))).toBe("🟤");
    expect(recordIcon(record({ type: "diaper", data: { urine_amount: "中" } }))).toBe("💦");
    expect(recordIcon(record({ type: "temperature" }))).toBe("🌡️");
  });
});

describe("recordTypeLabel", () => {
  it("映射三种记录类型的中文名", () => {
    expect(recordTypeLabel("feed")).toBe("喂养");
    expect(recordTypeLabel("diaper")).toBe("尿布");
    expect(recordTypeLabel("temperature")).toBe("体温");
  });
});

describe("cardFromRecord", () => {
  it("喂养记录按成分归属到对应卡片", () => {
    expect(cardFromRecord(record({ type: "feed", data: { breast_min: 15 } })).key).toBe("breast");
    expect(cardFromRecord(record({ type: "feed", data: { bottle_ml: 60 } })).key).toBe("breast");
    expect(cardFromRecord(record({ type: "feed", data: { milk_ml: 90 } })).key).toBe("milk");
    expect(cardFromRecord(record({ type: "feed", data: { water_ml: 20 } })).key).toBe("water");
    expect(cardFromRecord(record({ type: "feed", data: { solid_count: 1 } })).key).toBe("solid");
  });

  it("尿布记录按大小便组合归属到对应卡片", () => {
    expect(
      cardFromRecord(record({ type: "diaper", data: { urine_amount: "中", stool_amount: "多" } }))
        .key,
    ).toBe("mixed");
    expect(cardFromRecord(record({ type: "diaper", data: { stool_amount: "多" } })).key).toBe(
      "poo",
    );
    expect(cardFromRecord(record({ type: "diaper", data: { urine_amount: "中" } })).key).toBe(
      "pee",
    );
  });

  it("体温记录归属体温卡", () => {
    const card = cardFromRecord(record({ type: "temperature", data: { celsius: 37 } }));
    expect(card.key).toBe("temp");
    expect(card.type).toBe("temperature");
  });
});

describe("时间格式化", () => {
  it("formatTime 输出本地 HH:mm", () => {
    const local = new Date(2026, 7, 19, 14, 5);
    expect(formatTime(local.toISOString())).toBe("14:05");
  });

  it("formatDateTime 输出 MM-DD HH:mm", () => {
    const local = new Date(2026, 7, 9, 8, 30);
    expect(formatDateTime(local.toISOString())).toBe("08-09 08:30");
  });
});
