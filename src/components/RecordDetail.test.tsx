// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordDetail from "./RecordDetail";
import type { RecordItem, Session } from "../types/app";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

const currentRecord: RecordItem = {
  id: "record",
  householdId: "household",
  babyId: "baby",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  updatedBy: "caregiver",
  updatedByNickname: "妈妈",
  type: "medicine",
  recordTime: "2026-08-21T08:00:00.000Z",
  remark: "当前备注",
  fieldValues: { formulaMl: 30 },
  recordTypeSnapshot: {
    id: "medicine",
    typeKey: "medicine",
    name: "用药",
    icon: "medication",
    sortOrder: 0,
    enabled: true,
    fields: [],
  },
  status: "active",
  currentVersion: 2,
  updatedAt: "2026-08-21T08:00:00.000Z",
};

describe("记录详情", () => {
  it("显示当前和历史版本中的备注", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          versions: [
            {
              snapshot: {
                id: "revision-1",
                recordId: "record",
                version: 1,
                type: "medicine",
                recordTime: "2026-08-21T07:55:00.000Z",
                remark: "旧备注",
                fieldValues: { formulaMl: 25 },
                recordTypeSnapshot: currentRecord.recordTypeSnapshot,
              },
              changedBy: "caregiver",
              changedByNickname: "妈妈",
              changedAt: "2026-08-21T07:55:00.000Z",
            },
          ],
        }),
      ),
    );

    render(
      <RecordDetail
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onUpdated={vi.fn()}
        record={currentRecord}
        session={session}
      />,
    );

    expect(screen.getByText("当前备注")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: /版本 v1/ })).toBeTruthy());
    expect(screen.getByText("版本 v1").className).toContain("MuiTypography-body2");
    expect(screen.getByRole("button", { name: /版本 v1.*备注 旧备注/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /版本 v1/ }));
    expect(screen.getByText("旧备注")).toBeTruthy();
  });

  it("作废记录使用中性的恢复操作并在摘要卡片置灰", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ versions: [] })));

    render(
      <RecordDetail
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onUpdated={vi.fn()}
        record={{ ...currentRecord, status: "voided" }}
        session={session}
      />,
    );

    const button = await screen.findByRole("button", { name: "恢复" });
    expect(button.className).toContain("MuiButton-colorInherit");
    expect(screen.queryByRole("button", { name: "取消作废" })).toBeNull();
    expect(screen.queryByText("作废")).toBeNull();
    expect(
      getComputedStyle(screen.getByText("用药").closest(".MuiCard-root") as Element).opacity,
    ).toBe("0.6");
    expect(screen.getByTestId("MedicationIcon").getAttribute("class")).toContain(
      "MuiSvgIcon-colorDisabled",
    );
  });

  it("将返回操作放在底部而不是顶栏", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ versions: [] })));
    const onBack = vi.fn();

    render(
      <RecordDetail
        onBack={onBack}
        onEdit={vi.fn()}
        onUpdated={vi.fn()}
        record={currentRecord}
        session={session}
      />,
    );

    const returnButton = await screen.findByRole("button", { name: "返回" });
    expect(returnButton.closest("header")).toBeNull();
    expect(returnButton.closest("footer")).toBeTruthy();
    fireEvent.click(returnButton);
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("未修改的记录不显示历史版本，并在详情卡片标记当前版本", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ versions: [] })));

    render(
      <RecordDetail
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onUpdated={vi.fn()}
        record={{ ...currentRecord, currentVersion: 1 }}
        session={session}
      />,
    );

    expect((await screen.findAllByText("当前版本 v1")).length).toBeGreaterThan(0);
    expect(screen.queryByText("最新版本 v1")).toBeNull();
    expect(screen.queryByRole("heading", { name: "历史版本" })).toBeNull();
  });

  it("查看历史版本后可以从详情卡片返回当前版本", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          versions: [
            {
              snapshot: {
                id: "revision-1",
                recordId: "record",
                version: 1,
                type: "medicine",
                recordTime: "2026-08-21T07:55:00.000Z",
                remark: "旧备注",
                fieldValues: { formulaMl: 25 },
                recordTypeSnapshot: currentRecord.recordTypeSnapshot,
              },
              changedBy: "caregiver",
              changedByNickname: "妈妈",
              changedAt: "2026-08-21T07:55:00.000Z",
            },
          ],
        }),
      ),
    );

    render(
      <RecordDetail
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onUpdated={vi.fn()}
        record={currentRecord}
        session={session}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /版本 v1/ }));
    expect(screen.getByText("历史版本 v1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "返回当前版本" }));
    expect(screen.getAllByText("当前版本 v2").length).toBeGreaterThan(0);
  });
});
