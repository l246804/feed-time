// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import AppPage from "./AppPage";

afterEach(cleanup);

describe("MUI 全页布局", () => {
  it("只提供一个可滚动的内容区域并固定底部操作", () => {
    render(
      <AppPage footer={<button type="button">保存</button>} title="长表单">
        <div style={{ height: "1200px" }}>很多字段</div>
      </AppPage>,
    );
    const page = screen.getByRole("main", { name: "长表单" });
    const scrollArea = screen.getByRole("region", { name: "长表单内容" });
    expect(page.getAttribute("aria-label")).toBe("长表单");
    expect(scrollArea.getAttribute("aria-label")).toBe("长表单内容");
    expect(scrollArea.getAttribute("tabindex")).toBe("0");
    expect(document.querySelectorAll("[data-page-scroll]")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
  });

  it("返回按钮位于标题左侧", () => {
    const onBack = () => undefined;
    render(
      <AppPage onBack={onBack} title="详情">
        <div>内容</div>
      </AppPage>,
    );

    const returnButton = screen.getByRole("button", { name: "返回" });
    expect(returnButton.parentElement?.firstElementChild).toBe(returnButton);
  });
});
