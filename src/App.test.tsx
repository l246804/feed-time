// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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

  it("关闭新增记录后再次打开会重置上一次的表单", async () => {
    const config = {
      householdId: "household",
      mlStep: 5,
      groupWindowMinutes: 5,
      dictionaries: {
        diaper_amount: [
          {
            id: "amount",
            kind: "diaper_amount",
            itemKey: "medium",
            label: "中",
            sortOrder: 0,
            enabled: true,
            isDefault: true,
          },
        ],
        diaper_shape: [],
        diaper_color: [],
        special_event: [],
      },
    };
    let babyCount = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (path === "/api/households") {
        return new Response(
          JSON.stringify({
            household: { id: "household", name: "团团家", inviteCode: "ABC123" },
            caregiver: { id: "caregiver", nickname: "妈妈" },
            sessionToken: "session-token",
          }),
        );
      }
      if (path.startsWith("/api/config?")) return new Response(JSON.stringify({ config }));
      if (path.startsWith("/api/babies?")) return new Response(JSON.stringify({ babies: [] }));
      if (path === "/api/babies") {
        babyCount += 1;
        return new Response(
          JSON.stringify({
            baby: { id: `baby-${babyCount}`, name: babyCount === 1 ? "团团" : "圆圆" },
          }),
        );
      }
      if (path.startsWith("/api/records?")) return new Response(JSON.stringify({ records: [] }));
      throw new Error(`unexpected request: ${path}`);
    });

    render(<App />);
    fireEvent.change(screen.getByLabelText("家庭名称"), { target: { value: "团团家" } });
    fireEvent.change(screen.getByLabelText("你的昵称"), { target: { value: "妈妈" } });
    fireEvent.click(screen.getByRole("button", { name: "创建并开始" }));
    await screen.findByRole("heading", { name: "先添加宝宝" });

    fireEvent.change(await screen.findByLabelText("宝宝名称"), { target: { value: "团团" } });
    fireEvent.click(await screen.findByRole("button", { name: "添加宝宝" }));
    await screen.findByRole("heading", { name: "记录时间线" });

    fireEvent.click(screen.getByRole("button", { name: "添加宝宝" }));
    await screen.findByRole("heading", { name: "添加宝宝" });
    fireEvent.change(screen.getByLabelText("宝宝名称"), { target: { value: "圆圆" } });
    fireEvent.click(screen.getByRole("button", { name: "添加" }));
    await screen.findByRole("option", { name: "圆圆" });

    fireEvent.click(screen.getByRole("button", { name: "新增记录" }));
    const type = screen.getByLabelText("记录类型") as HTMLSelectElement;
    fireEvent.change(type, { target: { value: "diaper" } });
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    fireEvent.click(screen.getByRole("button", { name: "新增记录" }));

    expect((screen.getByLabelText("记录类型") as HTMLSelectElement).value).toBe("feed");
  });
});
