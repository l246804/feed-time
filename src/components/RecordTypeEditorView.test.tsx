// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordTypeEditorView from "./RecordTypeEditorView";
import type { Session } from "../types/app";

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("记录类型配置页", () => {
  it("编辑已有类型时保存名称和图标", async () => {
    const onSaved = vi.fn();
    const recordType = {
      id: "sleep-id",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 0,
      enabled: true,
      fields: [],
    };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ recordType: { ...recordType, name: "午睡", icon: "star" } })),
      );
    render(
      <RecordTypeEditorView
        onBack={() => undefined}
        onSaved={onSaved}
        recordType={recordType}
        session={session}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "类型名称" }), {
      target: { value: "午睡" },
    });
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "图标" }));
    fireEvent.click(await screen.findByText("星星"));
    fireEvent.click(screen.getByRole("button", { name: "保存记录类型" }));

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "午睡" })),
    );
    expect(fetchMock.mock.calls[0][0]).toBe("/api/record-types/sleep-id");
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toMatchObject({
      householdId: "household",
      name: "午睡",
      icon: "star",
    });
  });

  it("编辑已有类型的字段时留在当前页面并同步类型状态", async () => {
    const onSaved = vi.fn();
    const onRecordTypeChange = vi.fn();
    const recordType = {
      id: "medicine-id",
      typeKey: "medicine",
      name: "用药",
      icon: "medication",
      sortOrder: 0,
      enabled: true,
      fields: [
        {
          id: "dose-id",
          fieldKey: "dose",
          name: "剂量",
          kind: "number" as const,
          required: true,
          unit: "ml",
          step: 1,
          sortOrder: 0,
          enabled: true,
          options: [],
        },
        {
          id: "remark-id",
          fieldKey: "remarkField",
          name: "说明",
          kind: "text" as const,
          required: false,
          sortOrder: 1,
          enabled: true,
          options: [],
        },
      ],
    };
    const updated = {
      ...recordType,
      fields: [recordType.fields[1], recordType.fields[0]].map((field, index) => ({
        ...field,
        sortOrder: index,
      })),
    };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ recordType: updated })));
    render(
      <RecordTypeEditorView
        onBack={() => undefined}
        onRecordTypeChange={onRecordTypeChange}
        onSaved={onSaved}
        recordType={recordType}
        session={session}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "下移字段剂量" }));

    await waitFor(() => expect(onRecordTypeChange).toHaveBeenCalledWith(updated));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("main", { name: "编辑记录类型" })).toBeTruthy();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/record-fields/dose-id/move");
  });
});
