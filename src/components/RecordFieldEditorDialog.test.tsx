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
  it("新增字段默认选择第一个字段类型", () => {
    render(
      <AppThemeProvider>
        <RecordFieldEditorDialog onClose={() => undefined} onSubmit={vi.fn()} open />
      </AppThemeProvider>,
    );

    expect(screen.getByRole("combobox", { name: "字段类型" }).textContent).toContain("数值");
    expect((screen.getByRole("checkbox", { name: "此字段必填" }) as HTMLInputElement).checked).toBe(
      true,
    );
    expect(screen.queryByText("请选择字段类型")).toBeNull();
  });

  it("必填字段为空时在字段下显示校验信息", () => {
    render(
      <AppThemeProvider>
        <RecordFieldEditorDialog onClose={() => undefined} onSubmit={vi.fn()} open />
      </AppThemeProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "保存字段" }));

    expect(screen.getByText("请填写字段名称")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "字段名称" }).getAttribute("aria-invalid")).toBe(
      "true",
    );
  });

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
    expect(screen.getByRole("combobox", { name: "默认选项" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "默认选项（可选）" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "保存字段" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "dictionary", optionsText: "口服\n外用" }),
      ),
    );
  });

  it("线框标签有完整缺口且可选字段不显示可选文案", async () => {
    render(
      <AppThemeProvider>
        <RecordFieldEditorDialog onClose={() => undefined} onSubmit={vi.fn()} open />
      </AppThemeProvider>,
    );

    const nameInput = screen.getByRole("textbox", { name: "字段名称" });
    const nameControl = nameInput.closest(".MuiFormControl-root");
    expect(
      nameControl?.querySelector("fieldset legend span")?.textContent?.replace(/\s/g, ""),
    ).toBe("字段名称*");

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "字段类型" }));
    fireEvent.click(await screen.findByRole("option", { name: "数值" }));
    expect(screen.getByRole("textbox", { name: "单位" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "单位（可选）" })).toBeNull();
    expect(screen.getByRole("spinbutton", { name: "默认值" })).toBeTruthy();
    expect(screen.queryByRole("spinbutton", { name: "默认值（可选）" })).toBeNull();
  });
});
