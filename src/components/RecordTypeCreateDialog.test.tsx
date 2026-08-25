// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordTypeCreateDialog from "./RecordTypeCreateDialog";
import AppThemeProvider from "../AppThemeProvider";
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

describe("记录类型创建弹窗", () => {
  it("空值下拉框的标签保持线框缺口", () => {
    render(
      <AppThemeProvider>
        <RecordTypeCreateDialog
          onClose={() => undefined}
          onSaved={() => undefined}
          open
          session={session}
        />
      </AppThemeProvider>,
    );
    const select = screen.getByRole("combobox", { name: "图标" });
    const control = select.closest(".MuiFormControl-root");
    const legend = control?.querySelector("fieldset legend");
    expect(legend).toBeTruthy();
    expect(getComputedStyle(legend as Element).maxWidth).toBe("100%");
  });

  it("只提交类型基本信息并创建空字段配置", async () => {
    const onSaved = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          recordType: {
            id: "medicine",
            typeKey: "medicine",
            name: "用药",
            icon: "favorite",
            sortOrder: 0,
            enabled: true,
            fields: [],
          },
        }),
      ),
    );
    render(
      <RecordTypeCreateDialog onClose={() => undefined} onSaved={onSaved} open session={session} />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "类型名称" }), {
      target: { value: "用药" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: "medicine" })),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toMatchObject({
      householdId: "household",
      name: "用药",
      fields: [],
    });
    expect(screen.queryByRole("button", { name: "添加字段" })).toBeNull();
  });
});
