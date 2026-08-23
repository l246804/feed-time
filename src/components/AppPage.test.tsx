// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vite-plus/test";
import AppPage from "./AppPage";

afterEach(cleanup);

describe("移动端全页布局", () => {
  it("只提供一个有确定视口高度的纵向滚动区", () => {
    render(
      <AppPage footer={<button type="button">保存</button>} title="长表单">
        <div style={{ height: "1200px" }}>很多字段</div>
      </AppPage>,
    );

    const page = screen.getByRole("main", { name: "长表单" });
    const scrollArea = screen.getByRole("region", { name: "长表单内容" });

    expect(page.getAttribute("style")).toBeNull();
    expect(page.classList.contains("app-page-with-footer")).toBe(true);
    const styles = readFileSync("src/styles.css", "utf8");
    const appPageRule = styles.match(/\.app-page\s*\{(?<declarations>[^}]*)\}/)?.groups
      ?.declarations;
    const scrollRule = styles.match(/\.app-page-scroll\s*\{(?<declarations>[^}]*)\}/)?.groups
      ?.declarations;
    expect(appPageRule).toContain("height: 100dvh");
    expect(appPageRule).toContain("overflow: hidden");
    expect(scrollRule).toContain("min-height: 0");
    expect(scrollRule).toContain("overflow-y: auto");
    expect(scrollArea.hasAttribute("data-page-scroll")).toBe(true);
    expect(document.querySelectorAll("[data-page-scroll]")).toHaveLength(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "保存" })).toBeTruthy();
  });
});
