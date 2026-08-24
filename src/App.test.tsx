// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import App from "./App";

function setMediaQueries({ dark = false, wide = false } = {}): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("prefers-color-scheme") ? dark : wide,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function mockLoadedHousehold(recordTypes: unknown[] = []): void {
  window.localStorage.setItem(
    "feedtime.session",
    JSON.stringify({
      householdId: "household",
      householdName: "团团家",
      inviteCode: "ABC123",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      sessionToken: "session-token",
    }),
  );
  window.localStorage.setItem("feedtime.baby", "baby-1");
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (path.startsWith("/api/config?")) {
      return new Response(
        JSON.stringify({
          config: {
            householdId: "household",
            mlStep: 5,
            milkDefaultMl: 10,
            waterDefaultMl: 10,
            groupWindowMinutes: 5,
            dictionaries: {
              diaper_amount: [],
              diaper_shape: [],
              diaper_color: [],
              special_event: [],
            },
          },
        }),
      );
    }
    if (path.startsWith("/api/babies?")) {
      return new Response(JSON.stringify({ babies: [{ id: "baby-1", name: "团团" }] }));
    }
    if (path.startsWith("/api/record-types?")) {
      return new Response(JSON.stringify({ recordTypes }));
    }
    if (path.startsWith("/api/records?")) {
      return new Response(JSON.stringify({ records: [] }));
    }
    throw new Error(`unexpected request: ${path}`);
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.classList.remove("dark");
  delete document.documentElement.dataset.themeMode;
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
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

  it("可以选择并保存跟随系统、浅色和深色模式", () => {
    setMediaQueries({ dark: true });
    render(<App />);

    expect(screen.getByRole("button", { name: "主题模式：跟随系统" })).toBeTruthy();
    expect(document.documentElement.dataset.themeMode).toBe("system");

    fireEvent.click(screen.getByRole("button", { name: "主题模式：跟随系统" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "浅色" }));
    expect(screen.getByRole("button", { name: "主题模式：浅色" })).toBeTruthy();
    expect(window.localStorage.getItem("feedtime.theme")).toBe("light");

    fireEvent.click(screen.getByRole("button", { name: "主题模式：浅色" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "深色" }));
    expect(screen.getByRole("button", { name: "主题模式：深色" })).toBeTruthy();
    expect(window.localStorage.getItem("feedtime.theme")).toBe("dark");

    fireEvent.click(screen.getByRole("button", { name: "主题模式：深色" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "跟随系统" }));
    expect(screen.getByRole("button", { name: "主题模式：跟随系统" })).toBeTruthy();
    expect(window.localStorage.getItem("feedtime.theme")).toBe("system");
  });

  it("在宽屏使用自适应主导航", async () => {
    setMediaQueries({ wide: true });
    mockLoadedHousehold();

    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });

    expect(screen.getByRole("navigation", { name: "主导航" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "底部导航" })).toBeNull();
    expect(screen.getByRole("button", { name: "记录" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "新增" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    expect(await screen.findByRole("heading", { name: "记录配置" })).toBeTruthy();
  });

  it("从设置进入已有记录类型的 MUI 全页编辑器", async () => {
    setMediaQueries();
    mockLoadedHousehold([
      {
        id: "sleep-id",
        typeKey: "sleep",
        name: "睡眠",
        icon: "bedtime",
        sortOrder: 0,
        enabled: true,
        fields: [],
      },
    ]);

    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    await screen.findByRole("heading", { name: "记录配置" });
    fireEvent.click(screen.getByRole("button", { name: "编辑睡眠" }));

    expect(await screen.findByRole("main", { name: "编辑记录类型" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "类型名称" }) as HTMLInputElement).value).toBe(
      "睡眠",
    );
    expect(window.location.search).toContain("view=edit-record-type");
    expect(window.location.search).toContain("recordTypeId=sleep-id");
  });

  it("在应用入口完成类型停用、恢复、移动和删除确认", async () => {
    setMediaQueries();
    window.localStorage.setItem(
      "feedtime.session",
      JSON.stringify({
        householdId: "household",
        householdName: "团团家",
        inviteCode: "ABC123",
        caregiverId: "caregiver",
        caregiverNickname: "妈妈",
        sessionToken: "session-token",
      }),
    );
    window.localStorage.setItem("feedtime.baby", "baby-1");
    const config = {
      householdId: "household",
      mlStep: null,
      milkDefaultMl: null,
      waterDefaultMl: null,
      groupWindowMinutes: 5,
      dictionaries: { diaper_amount: [], diaper_shape: [], diaper_color: [], special_event: [] },
    };
    const sleepType = {
      id: "sleep-id",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 0,
      enabled: true,
      fields: [],
    };
    const temperatureType = {
      id: "temperature-id",
      typeKey: "temperature-custom",
      name: "体温记录",
      icon: "thermostat",
      sortOrder: 1,
      enabled: true,
      fields: [],
    };
    let recordTypes = [sleepType, temperatureType];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const path =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (path.startsWith("/api/config?")) return new Response(JSON.stringify({ config }));
      if (path.startsWith("/api/babies?")) {
        return new Response(JSON.stringify({ babies: [{ id: "baby-1", name: "团团" }] }));
      }
      if (path.startsWith("/api/records?")) return new Response(JSON.stringify({ records: [] }));
      if (path.startsWith("/api/record-types?")) {
        return new Response(JSON.stringify({ recordTypes }));
      }
      if (path === "/api/record-types/sleep-id" && init?.method === "PATCH") {
        const body = JSON.parse(typeof init.body === "string" ? init.body : "{}");
        recordTypes = recordTypes.map((recordType) =>
          recordType.id === sleepType.id
            ? { ...recordType, enabled: body.enabled ?? recordType.enabled }
            : recordType,
        );
        return new Response(JSON.stringify({ recordType: recordTypes[0] }));
      }
      if (path === "/api/record-types/sleep-id/move") {
        recordTypes = [recordTypes[1], recordTypes[0]].map((recordType, index) => ({
          ...recordType,
          sortOrder: index,
        }));
        return new Response(JSON.stringify({ recordTypes }));
      }
      if (path === "/api/record-types/temperature-id" && init?.method === "DELETE") {
        recordTypes = [recordTypes.find((recordType) => recordType.id === sleepType.id)!];
        return new Response(JSON.stringify({ recordTypes }));
      }
      throw new Error(`unexpected request: ${path}`);
    });

    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    await screen.findByRole("heading", { name: "记录配置" });
    fireEvent.click(screen.getByRole("button", { name: "停用睡眠" }));
    await screen.findByRole("button", { name: "启用睡眠" });
    fireEvent.click(screen.getByRole("button", { name: "启用睡眠" }));
    await screen.findByRole("button", { name: "停用睡眠" });
    fireEvent.click(screen.getByRole("button", { name: "下移睡眠" }));
    await screen.findByRole("button", { name: "上移睡眠" });
    fireEvent.click(screen.getByRole("button", { name: "删除体温记录" }));
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "删除体温记录" })).toBeNull());
  });

  it("新家庭还没有宝宝时也能从 MUI 主导航进入空记录类型设置", async () => {
    window.localStorage.setItem(
      "feedtime.session",
      JSON.stringify({
        householdId: "household",
        householdName: "新家庭",
        inviteCode: "ABC123",
        caregiverId: "caregiver",
        caregiverNickname: "妈妈",
        sessionToken: "session-token",
      }),
    );
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (path.startsWith("/api/config?")) {
        return new Response(
          JSON.stringify({
            config: {
              householdId: "household",
              mlStep: null,
              milkDefaultMl: null,
              waterDefaultMl: null,
              groupWindowMinutes: 5,
              dictionaries: {
                diaper_amount: [],
                diaper_shape: [],
                diaper_color: [],
                special_event: [],
              },
            },
          }),
        );
      }
      if (path.startsWith("/api/babies?")) return new Response(JSON.stringify({ babies: [] }));
      if (path.startsWith("/api/record-types?")) {
        return new Response(JSON.stringify({ recordTypes: [] }));
      }
      throw new Error(`unexpected request: ${path}`);
    });

    render(<App />);
    await screen.findByRole("heading", { name: "先添加宝宝" });
    fireEvent.click(await screen.findByRole("button", { name: "设置" }));
    expect(await screen.findByText("还没有记录类型")).toBeTruthy();
    expect(screen.getByRole("button", { name: "新增记录类型" })).toBeTruthy();
  });

  it("关闭新增记录后再次打开会重置上一次的表单", async () => {
    const config = {
      householdId: "household",
      mlStep: 5,
      milkDefaultMl: 10,
      waterDefaultMl: 10,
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
    const recordTypes = [
      {
        id: "formula",
        typeKey: "formula",
        name: "奶粉",
        icon: "milk",
        sortOrder: 0,
        enabled: true,
        fields: [],
      },
      {
        id: "diaper",
        typeKey: "diaper",
        name: "尿布",
        icon: "package",
        sortOrder: 1,
        enabled: true,
        fields: [],
      },
    ];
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
      if (path.startsWith("/api/record-types?")) {
        return new Response(JSON.stringify({ recordTypes }));
      }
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
    expect(screen.getByRole("navigation", { name: "底部导航" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "记录" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "新增" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "统计" })).toBeNull();
    expect(screen.getByRole("button", { name: "设置" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    expect(await screen.findByRole("heading", { name: "记录配置" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "新增记录类型" }));
    expect(await screen.findByRole("main", { name: "新增记录类型" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    await screen.findByRole("heading", { name: "记录配置" });
    fireEvent.click(screen.getByRole("button", { name: "记录" }));
    expect(window.location.search).not.toContain("view=stats");
    expect(screen.queryByRole("combobox", { name: "选择宝宝" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "添加宝宝" }));
    await screen.findByRole("heading", { name: "添加宝宝" });
    fireEvent.change(screen.getByLabelText("宝宝名称"), { target: { value: "圆圆" } });
    fireEvent.click(screen.getByRole("button", { name: "添加" }));
    expect((await screen.findByRole("combobox", { name: "选择宝宝" })).textContent).toContain(
      "圆圆",
    );

    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    expect(screen.getByRole("heading", { name: "选择记录类型" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "尿布" }));
    fireEvent.click(screen.getByRole("button", { name: "下一步" }));
    expect(screen.getByRole("heading", { name: "填写尿布详情" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "上一步" }));
    await screen.findByRole("heading", { name: "选择记录类型" });
    fireEvent.click(screen.getByRole("button", { name: "记录" }));
    await screen.findByRole("heading", { name: "记录时间线" });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));

    expect(screen.getByRole("button", { name: "奶粉" })).toBeTruthy();
  });

  it("从直接链接的编辑页返回时会把地址同步到详情", async () => {
    const session = {
      householdId: "household",
      householdName: "团团家",
      inviteCode: "ABC123",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      sessionToken: "session-token",
    };
    const config = {
      householdId: "household",
      mlStep: 5,
      milkDefaultMl: 10,
      waterDefaultMl: 10,
      groupWindowMinutes: 5,
      dictionaries: {
        diaper_amount: [],
        diaper_shape: [],
        diaper_color: [],
        special_event: [],
      },
    };
    const recordTypes = [
      {
        id: "formula",
        typeKey: "formula",
        name: "奶粉",
        icon: "milk",
        sortOrder: 0,
        enabled: true,
        fields: [
          {
            id: "amount",
            fieldKey: "amountMl",
            name: "奶量",
            kind: "number",
            required: true,
            unit: "ml",
            step: 5,
            sortOrder: 0,
            enabled: true,
            options: [],
          },
        ],
      },
    ];
    const record = {
      id: "record-1",
      householdId: "household",
      babyId: "baby-1",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      type: "formula",
      occurredAt: "2026-08-23T08:00:00.000Z",
      data: { amountMl: 60, note: "晨间" },
      status: "active",
      version: 1,
      updatedAt: "2026-08-23T08:00:00.000Z",
    };
    window.localStorage.setItem("feedtime.session", JSON.stringify(session));
    window.localStorage.setItem("feedtime.baby", "baby-1");
    window.history.replaceState({}, "", "/?view=edit-record&recordId=record-1");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (path.startsWith("/api/config?")) return new Response(JSON.stringify({ config }));
      if (path.startsWith("/api/babies?")) {
        return new Response(JSON.stringify({ babies: [{ id: "baby-1", name: "团团" }] }));
      }
      if (path.startsWith("/api/record-types?")) {
        return new Response(JSON.stringify({ recordTypes }));
      }
      if (path.startsWith("/api/records?")) {
        return new Response(JSON.stringify({ records: [record] }));
      }
      if (path.startsWith("/api/records/record-1/versions?")) {
        return new Response(
          JSON.stringify({
            versions: [
              {
                snapshot: { ...record, recordId: record.id },
                changedBy: "caregiver",
                changedByNickname: "妈妈",
                changedAt: record.updatedAt,
              },
            ],
          }),
        );
      }
      throw new Error(`unexpected request: ${path}`);
    });

    render(<App />);
    expect(await screen.findByRole("main", { name: "编辑记录" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "详情" }));

    expect(await screen.findByRole("main", { name: "奶粉" })).toBeTruthy();
    expect(window.location.search).toContain("view=record");
    expect(window.location.search).not.toContain("view=edit-record");
  });
});
