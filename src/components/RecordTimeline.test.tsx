// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordTimeline from "./RecordTimeline";
import type { HouseholdConfig, RecordItem, RecordTypeDefinition } from "../types/app";

afterEach(cleanup);

const config: HouseholdConfig = {
  householdId: "household",
  mlStep: 5,
  milkDefaultMl: 10,
  waterDefaultMl: 10,
  groupWindowMinutes: 5,
  dictionaries: {
    diaper_amount: [
      {
        id: "amount",
        kind: "diaper_amount",
        itemKey: "medium",
        label: "中",
        sortOrder: 0,
        enabled: true,
        isDefault: true,
      },
    ],
    diaper_shape: [],
    diaper_color: [],
    special_event: [
      {
        id: "event",
        kind: "special_event",
        itemKey: "other",
        label: "其他",
        sortOrder: 0,
        enabled: true,
        isDefault: true,
      },
    ],
  },
};

const recordTypes: RecordTypeDefinition[] = [
  {
    id: "feed",
    typeKey: "feed",
    name: "旧版喂养",
    icon: "baby",
    sortOrder: 0,
    enabled: false,
    fields: [
      {
        id: "formula",
        fieldKey: "formulaMl",
        name: "奶粉",
        kind: "number",
        required: false,
        unit: "ml",
        step: 5,
        sortOrder: 0,
        enabled: true,
        options: [],
      },
    ],
  },
  {
    id: "medicine",
    typeKey: "medicine",
    name: "用药",
    icon: "pill",
    sortOrder: 1,
    enabled: true,
    fields: [
      {
        id: "dose",
        fieldKey: "dose",
        name: "剂量",
        kind: "number",
        required: true,
        unit: "ml",
        step: 0.5,
        sortOrder: 0,
        enabled: true,
        options: [],
      },
      {
        id: "method",
        fieldKey: "method",
        name: "方式",
        kind: "dictionary",
        required: true,
        sortOrder: 1,
        enabled: true,
        options: [
          {
            id: "oral",
            optionKey: "oral",
            label: "口服",
            sortOrder: 0,
            enabled: true,
            isDefault: true,
          },
        ],
      },
    ],
  },
];

function record(id: string, data: RecordItem["data"], occurredAt: string): RecordItem {
  return {
    id,
    householdId: "household",
    babyId: "baby",
    caregiverId: "caregiver",
    caregiverNickname: "妈妈",
    type: "feed",
    occurredAt,
    data,
    status: "active",
    version: 1,
    updatedAt: occurredAt,
  };
}

describe("记录时间线", () => {
  it("显示有内容的备注，隐藏空备注，并把点击交给详情入口", () => {
    const onSelect = vi.fn();
    render(
      <RecordTimeline
        config={config}
        onSelect={onSelect}
        recordTypes={recordTypes}
        records={[
          record("with-note", { formulaMl: 30, note: "睡前奶" }, "2026-08-21T08:00:00.000Z"),
          record("without-note", { formulaMl: 20 }, "2026-08-21T07:57:00.000Z"),
        ]}
      />,
    );

    expect(screen.getByText("备注：睡前奶")).toBeTruthy();
    expect(screen.queryByText("备注：无")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /睡前奶/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "with-note" }));
  });

  it("用动态字段定义生成类型名称和摘要", () => {
    render(
      <RecordTimeline
        config={config}
        onSelect={() => undefined}
        recordTypes={recordTypes}
        records={[
          {
            ...record(
              "medicine",
              { dose: 2.5, method: "oral", note: "退烧药" },
              "2026-08-21T09:00:00.000Z",
            ),
            type: "medicine",
          },
        ]}
      />,
    );

    expect(screen.getByText("用药")).toBeTruthy();
    expect(screen.getByText("剂量 2.5 ml · 方式 口服")).toBeTruthy();
  });
});
