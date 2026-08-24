import { describe, expect, it } from "vite-plus/test";
import { groupRecordsByDay } from "./timeline";
import type { RecordItem } from "../types/app";

function record(id: string, recordTime: string): RecordItem {
  return {
    id,
    householdId: "household",
    babyId: "baby",
    caregiverId: "caregiver",
    caregiverNickname: "妈妈",
    updatedBy: "caregiver",
    updatedByNickname: "妈妈",
    type: "sleep",
    recordTime,
    remark: null,
    fieldValues: { duration: 5 },
    recordTypeSnapshot: {
      id: "sleep",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 0,
      enabled: true,
      fields: [],
    },
    status: "active",
    currentVersion: 1,
    updatedAt: recordTime,
  };
}

describe("时间线记录组", () => {
  it("以组内第一条记录为锚点，并按自然日拆分跨日数据", () => {
    const days = groupRecordsByDay(
      [
        record("late", "2026-08-21T00:04:00+08:00"),
        record("first", "2026-08-20T23:59:00+08:00"),
        record("outside", "2026-08-20T23:55:00+08:00"),
        record("next-day", "2026-08-21T00:01:00+08:00"),
      ],
      5,
    );

    expect(days).toHaveLength(2);
    expect(days[0].groups).toHaveLength(1);
    expect(days[0].groups[0].records.map((item) => item.id)).toEqual(["late", "next-day"]);
    expect(days[1].groups).toHaveLength(1);
    expect(days[1].groups[0].records.map((item) => item.id)).toEqual(["first", "outside"]);
  });
});
