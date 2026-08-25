// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import AppThemeProvider from "../AppThemeProvider";
import NumberField from "./NumberField";

function NumberFieldHarness() {
  const [value, setValue] = useState("1");
  return <NumberField label="数量" min={0} onChange={setValue} step={0.5} value={value} />;
}

describe("NumberField", () => {
  it("在两侧提供按步进调整按钮并保持 MUI 数字输入", () => {
    render(
      <AppThemeProvider>
        <NumberFieldHarness />
      </AppThemeProvider>,
    );

    expect((screen.getByRole("spinbutton", { name: "数量" }) as HTMLInputElement).value).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "数量增加" }));
    expect((screen.getByRole("spinbutton", { name: "数量" }) as HTMLInputElement).value).toBe(
      "1.5",
    );
    fireEvent.click(screen.getByRole("button", { name: "数量减少" }));
    expect((screen.getByRole("spinbutton", { name: "数量" }) as HTMLInputElement).value).toBe("1");
  });
});
