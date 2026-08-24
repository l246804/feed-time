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
  it("在一个全页流程中添加字典字段并保存类型", async () => {
    const onSaved = vi.fn();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          recordType: {
            id: "medicine",
            typeKey: "medicine",
            name: "用药",
            icon: "notebook-pen",
            sortOrder: 0,
            enabled: true,
            fields: [],
          },
        }),
      ),
    );
    render(<RecordTypeEditorView onBack={() => undefined} onSaved={onSaved} session={session} />);

    fireEvent.change(screen.getByRole("textbox", { name: "类型名称" }), {
      target: { value: "用药" },
    });
    fireEvent.click(screen.getByRole("button", { name: "添加字段" }));
    fireEvent.change(screen.getByRole("textbox", { name: "字段名称 1" }), {
      target: { value: "方式" },
    });
    const kindControl = screen.getByRole("combobox", { name: "字段类型 1" });
    expect(kindControl.tagName).toBe("BUTTON");
    fireEvent.click(kindControl);
    const dictionaryOption = await screen.findByRole("option", { name: "字典" });
    fireEvent.pointerDown(dictionaryOption, { pointerType: "mouse" });
    fireEvent.click(dictionaryOption, { detail: 1 });
    fireEvent.change(screen.getByRole("textbox", { name: "字典选项 1" }), {
      target: { value: "口服\n外用" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存类型" }));

    await waitFor(() =>
      expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: "medicine" })),
    );
    const request = fetchMock.mock.calls[0];
    const body = JSON.parse((request[1] as RequestInit).body as string) as {
      name: string;
      fields: { kind: string; options: string[] }[];
    };
    expect(body).toMatchObject({
      name: "用药",
      fields: [{ kind: "dictionary", options: ["口服", "外用"] }],
    });
  });
});
