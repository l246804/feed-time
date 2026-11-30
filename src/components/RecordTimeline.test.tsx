// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordTimeline from "./RecordTimeline";
import type { HouseholdConfig, RecordItem, RecordTypeDefinition } from "../types/app";

afterEach(cleanup);

const config: HouseholdConfig = {
  householdId: "household",
  groupWindowMinutes: 5,
};

const recordTypes: RecordTypeDefinition[] = [
  {
    id: "medicine",
    typeKey: "medicine",
    name: "用药",
    icon: "medication",
    sortOrder: 0,
    enabled: true,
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
    icon: "medication",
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

function record(
  id: string,
  fieldValues: RecordItem["fieldValues"],
  recordTime: string,
): RecordItem {
  return {
    id,
    householdId: "household",
    babyId: "baby",
    caregiverId: "caregiver",
    caregiverNickname: "妈妈",
    updatedBy: "caregiver",
    updatedByNickname: "妈妈",
    type: "medicine",
    recordTime,
    remark: typeof fieldValues.remark === "string" ? String(fieldValues.remark) : null,
    fieldValues: Object.fromEntries(
      Object.entries(fieldValues).filter(([key]) => key !== "remark"),
    ),
    recordTypeSnapshot: recordTypes[1],
    status: "active",
    currentVersion: 1,
    updatedAt: recordTime,
  };
}

describe("记录时间线", () => {
  it("显示有内容的备注，隐藏空备注，并把点击交给详情入口", () => {
    const onSelect = vi.fn();
    render(
      <RecordTimeline
        config={config}
        onSelect={onSelect}
        records={[
          record("with-note", { dose: 30, remark: "睡前奶" }, "2026-08-21T08:00:00.000Z"),
          record("without-note", { dose: 20 }, "2026-08-21T07:57:00.000Z"),
        ]}
      />,
    );

    expect(screen.getByText("备注 睡前奶")).toBeTruthy();
    expect(screen.queryByText("备注 无")).toBeNull();
    expect(screen.queryByText(/同一时段 ·/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /睡前奶/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "with-note" }));
  });

  it("用动态字段定义生成类型名称和摘要", () => {
    render(
      <RecordTimeline
        config={config}
        onSelect={() => undefined}
        records={[
          {
            ...record(
              "medicine",
              { dose: 2.5, method: "oral", remark: "退烧药" },
              "2026-08-21T09:00:00.000Z",
            ),
            type: "medicine",
          },
        ]}
      />,
    );

    expect(screen.getByText("用药")).toBeTruthy();
    expect(screen.getByText("剂量 2.5 ml").closest(".MuiChip-root")?.className).toContain(
      "MuiChip-colorPrimary",
    );
    expect(screen.getByText("方式 口服")).toBeTruthy();
  });

  it("作废记录隐藏状态标签并使用禁用色区分", () => {
    render(
      <RecordTimeline
        config={config}
        onSelect={() => undefined}
        records={[
          {
            ...record("voided", { dose: 30 }, "2026-08-21T08:00:00.000Z"),
            status: "voided",
          },
        ]}
      />,
    );

    expect(screen.queryByText("作废")).toBeNull();
    expect(screen.getByTestId("MedicationIcon").getAttribute("class")).toContain(
      "MuiSvgIcon-colorDisabled",
    );
  });

  it("有更多记录时显示加载更早按钮并触发加载", () => {
    const onLoadMore = vi.fn();
    render(
      <RecordTimeline
        config={config}
        onSelect={() => undefined}
        records={[record("only", { dose: 30 }, "2026-08-21T08:00:00.000Z")]}
        loadMore={{ hasMore: true, loading: false, onLoadMore }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "加载更早的记录" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("加载中时按钮禁用", () => {
    render(
      <RecordTimeline
        config={config}
        onSelect={() => undefined}
        records={[record("only", { dose: 30 }, "2026-08-21T08:00:00.000Z")]}
        loadMore={{ hasMore: true, loading: true, onLoadMore: () => undefined }}
      />,
    );

    const button = screen.getByText("加载更早的记录").closest("button");
    expect(button).toBeTruthy();
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("没有更多记录时不显示加载更早按钮", () => {
    render(
      <RecordTimeline
        config={config}
        onSelect={() => undefined}
        records={[record("only", { dose: 30 }, "2026-08-21T08:00:00.000Z")]}
        loadMore={{ hasMore: false, loading: false, onLoadMore: () => undefined }}
      />,
    );

    expect(screen.queryByText("加载更早的记录")).toBeNull();
  });
});
