// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import AppThemeProvider from "../AppThemeProvider";
import type { RecordFieldDefinition } from "../types/app";
import RecordFieldEditorDialog from "./RecordFieldEditorDialog";

const textField: RecordFieldDefinition = {
  id: "field-id",
  fieldKey: "field",
  name: "说明",
  kind: "text",
  required: false,
  sortOrder: 0,
  enabled: true,
  options: [],
};

afterEach(() => cleanup());

describe("记录字段编辑对话框", () => {
  it("允许已有文本字段改为字典并填写选项", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <AppThemeProvider>
        <RecordFieldEditorDialog
          field={textField}
          onClose={() => undefined}
          onSubmit={onSubmit}
          open
        />
      </AppThemeProvider>,
    );

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "字段类型" }));
    fireEvent.click(await screen.findByText("字典"));
    const options = screen.getByRole("textbox", { name: "字典选项" });
    expect((options as HTMLTextAreaElement).disabled).toBe(false);
    fireEvent.change(options, { target: { value: "口服\n外用" } });
    expect(screen.getByRole("combobox", { name: "默认选项（可选）" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "保存字段" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "dictionary", optionsText: "口服\n外用" }),
      ),
    );
  });
});
