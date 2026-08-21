// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import App from "./App";

afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
  window.localStorage.clear();
});

describe("React 应用引导", () => {
  it("展示紧凑顶栏和家庭引导", () => {
    render(<App />);

    expect(screen.getByRole("link", { name: "喂养时光首页" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "开始使用喂养时光" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "创建家庭" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "加入家庭" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "创建并开始" })).toBeTruthy();
  });

  it("可以切换并保存深色模式", () => {
    render(<App />);

    const toggle = screen.getByRole("button", { name: "切换到深色模式" });
    fireEvent.click(toggle);

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(screen.getByRole("button", { name: "切换到浅色模式" })).toBeTruthy();
    expect(window.localStorage.getItem("feedtime.theme")).toBe("dark");
  });
});
