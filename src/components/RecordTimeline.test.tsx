// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordTimeline from "./RecordTimeline";
import type { HouseholdConfig, RecordItem } from "../types/app";

afterEach(cleanup);

const config: HouseholdConfig = {
  householdId: "household",
  mlStep: 5,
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
  it("显示备注，没有备注时显示无，并把点击交给详情入口", () => {
    const onSelect = vi.fn();
    render(
      <RecordTimeline
        config={config}
        onSelect={onSelect}
        records={[
          record("with-note", { formulaMl: 30, note: "睡前奶" }, "2026-08-21T08:00:00.000Z"),
          record("without-note", { formulaMl: 20 }, "2026-08-21T07:57:00.000Z"),
        ]}
      />,
    );

    expect(screen.getByText("备注：睡前奶")).toBeTruthy();
    expect(screen.getByText("备注：无")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /睡前奶/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "with-note" }));
  });
});
