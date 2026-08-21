// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import RecordEditor from "./RecordEditor";
import type { HouseholdConfig, Session } from "../types/app";

afterEach(cleanup);

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

const config: HouseholdConfig = {
  householdId: "household",
  mlStep: 5,
  groupWindowMinutes: 5,
  dictionaries: {
    diaper_amount: [
      {
        id: "amount-small",
        kind: "diaper_amount",
        itemKey: "small",
        label: "少",
        sortOrder: 0,
        enabled: true,
        isDefault: false,
      },
      {
        id: "amount-medium",
        kind: "diaper_amount",
        itemKey: "medium",
        label: "中",
        sortOrder: 1,
        enabled: true,
        isDefault: true,
      },
    ],
    diaper_shape: [
      {
        id: "shape-pasty",
        kind: "diaper_shape",
        itemKey: "pasty",
        label: "糊",
        sortOrder: 0,
        enabled: true,
        isDefault: true,
      },
    ],
    diaper_color: [
      {
        id: "color-yellow",
        kind: "diaper_color",
        itemKey: "yellow",
        label: "黄",
        sortOrder: 0,
        enabled: true,
        isDefault: true,
      },
    ],
    special_event: [
      {
        id: "event-other",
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

describe("记录编辑器", () => {
  it("新建记录使用服务端字典默认项，并在切换类型时重置为对应默认项", () => {
    render(
      <RecordEditor
        babyId="baby"
        config={config}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    const type = screen.getByLabelText("记录类型") as HTMLSelectElement;
    expect(type.value).toBe("feed");

    fireEvent.change(type, { target: { value: "diaper" } });

    expect(screen.getByRole("combobox", { name: "小便量" }).textContent).toContain("中");
    expect(screen.getByRole("combobox", { name: "大便量" }).textContent).toContain("中");
    expect(screen.getByRole("combobox", { name: "大便形状" }).textContent).toContain("糊");
    expect(screen.getByRole("combobox", { name: "大便颜色" }).textContent).toContain("黄");
  });
});
