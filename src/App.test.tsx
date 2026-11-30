// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import App from "./App";

function setMediaQueries(wide = false): void {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("min-width") ? wide : false,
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

function seedSession(): void {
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
}

function mockLoadedHousehold(
  recordTypes: unknown[] = [],
  records: unknown[] = [],
  recordsFailed = false,
): void {
  seedSession();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (path.startsWith("/api/config?"))
      return new Response(
        JSON.stringify({ config: { householdId: "household", groupWindowMinutes: 5 } }),
      );
    if (path.startsWith("/api/babies?"))
      return new Response(JSON.stringify({ babies: [{ id: "baby-1", name: "团团" }] }));
    if (path.startsWith("/api/record-types?")) return new Response(JSON.stringify({ recordTypes }));
    if (path.startsWith("/api/records/")) {
      const id = path.slice("/api/records/".length).split("?")[0];
      const found = (records as Array<{ id: string }>).find((item) => item.id === id);
      return found
        ? new Response(JSON.stringify({ record: found }))
        : new Response(JSON.stringify({ error: true }), { status: 404 });
    }
    if (path.startsWith("/api/records?")) {
      return recordsFailed
        ? new Response(JSON.stringify({ error: true }), { status: 500 })
        : new Response(JSON.stringify({ records, hasMore: false }));
    }
    throw new Error(`unexpected request: ${path}`);
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
});

describe("React 应用引导", () => {
  it("展示 MUI 顶栏和家庭引导", () => {
    render(<App />);
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "开始使用" })).toBeTruthy();
    expect(screen.queryByText("喂养时光", { exact: true })).toBeNull();
    expect(screen.queryByRole("link", { name: "喂养时光首页" })).toBeNull();
    expect(screen.getByRole("heading", { name: "开始使用喂养时光" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "创建家庭" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "加入家庭" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "创建并开始" })).toBeTruthy();
  });

  it("可以切换主题模式", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "主题模式：跟随系统" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "深色" }));
    expect(screen.getByRole("button", { name: "主题模式：深色" })).toBeTruthy();
    expect(window.localStorage.getItem("feedtime.theme")).toBe("dark");
    await waitFor(() =>
      expect(document.documentElement.getAttribute("data-mui-color-scheme")).toBe("dark"),
    );
  });

  it("在宽屏显示主导航并进入空设置页", async () => {
    setMediaQueries(true);
    mockLoadedHousehold();
    render(<App />);
    const timelineHeading = await screen.findByRole("heading", { name: "记录时间线" });
    expect(timelineHeading.closest("header")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "主导航" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "选择宝宝" })).toBeTruthy();
    expect(screen.queryByText("当前宝宝：团团", { exact: true })).toBeNull();
    expect(screen.queryByText("选择宝宝", { exact: true })).toBeNull();
    expect(screen.queryByText(/当前宝宝 ·/)).toBeNull();
    expect(screen.queryByText("按发生日期查看照护记录，短时间内的记录会自动聚合。")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    const settingsHeading = await screen.findByRole("heading", { name: "记录配置" });
    expect(settingsHeading.closest("header")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "设置" })).toBeNull();
    expect(screen.getByText("暂无记录类型")).toBeTruthy();
  });

  it("新增记录类型只打开基本信息弹窗", async () => {
    mockLoadedHousehold();
    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(await screen.findByRole("button", { name: "新增记录类型" }));

    expect(await screen.findByRole("dialog", { name: "新增记录类型" })).toBeTruthy();
    expect(screen.queryByRole("main", { name: "新增记录类型" })).toBeNull();
    expect(screen.queryByRole("button", { name: "添加字段" })).toBeNull();
  });

  it("新增入口保留主导航，在类型列表中用弹窗填写记录", async () => {
    mockLoadedHousehold([
      {
        id: "formula",
        typeKey: "formula",
        name: "奶粉",
        icon: "local-drink",
        sortOrder: 0,
        enabled: true,
        fields: [],
      },
    ]);
    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));

    expect(screen.getByRole("navigation", { name: "底部导航" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "新增" }).getAttribute("aria-current")).toBe("page");
    expect(window.location.search).not.toContain("view=new-record");
    expect(screen.getByText("暂无字段配置")).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: "奶粉" }));
    const dialog = await screen.findByRole("dialog", { name: "新增奶粉记录" });
    expect(dialog).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "备注" })).toBeTruthy();
    expect(within(dialog).queryByText("新增记录", { exact: true })).toBeNull();
  });

  it("新增页没有类型时显示空状态", async () => {
    mockLoadedHousehold();
    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    fireEvent.click(screen.getByRole("button", { name: "新增" }));

    const addHeading = await screen.findByRole("heading", { name: "新增记录" });
    expect(addHeading.closest("header")).toBeTruthy();
    expect(screen.getByText("暂无记录类型")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("记录列表失败时仍可从设置进入新增类型页", async () => {
    mockLoadedHousehold([], [], true);
    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    expect(await screen.findByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    fireEvent.click(await screen.findByRole("button", { name: "新增记录类型" }));
    expect(await screen.findByRole("heading", { name: "新增记录类型" })).toBeTruthy();
  });

  it("可以从设置进入类型编辑器", async () => {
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
    fireEvent.click(await screen.findByRole("button", { name: "编辑睡眠" }));
    expect(await screen.findByRole("main", { name: "编辑记录类型" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "类型名称" }) as HTMLInputElement).value).toBe(
      "睡眠",
    );
  });

  it("从详情返回编辑页会恢复详情路由", async () => {
    const definition = {
      id: "sleep",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 0,
      enabled: true,
      fields: [],
    };
    const record = {
      id: "record-1",
      householdId: "household",
      babyId: "baby-1",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      updatedBy: "caregiver",
      updatedByNickname: "妈妈",
      type: "sleep",
      recordTime: "2026-08-23T08:00:00.000Z",
      remark: "晨间",
      fieldValues: {},
      recordTypeSnapshot: definition,
      status: "active",
      currentVersion: 1,
      updatedAt: "2026-08-23T08:00:00.000Z",
    };
    mockLoadedHousehold([definition], [record]);
    window.history.replaceState({}, "", "/?view=edit-record&recordId=record-1");
    render(<App />);
    expect(await screen.findByRole("main", { name: "编辑记录" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "详情" }));
    expect(await screen.findByRole("main", { name: "记录详情" })).toBeTruthy();
    const returnButton = screen.getByRole("button", { name: "返回" });
    expect(returnButton.closest("header")).toBeNull();
    expect(returnButton.closest("footer")).toBeTruthy();
    expect(window.location.search).toContain("view=record");
  });

  it("从新增列表打开记录填写弹窗", async () => {
    setMediaQueries();
    mockLoadedHousehold([
      {
        id: "sleep",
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
    fireEvent.click(screen.getByRole("button", { name: "新增" }));
    expect(await screen.findByRole("heading", { name: "新增记录" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "睡眠" }));
    expect(await screen.findByRole("dialog", { name: "新增睡眠记录" })).toBeTruthy();
  });

  it("首屏只加载一页并可点击加载更早记录追加下一页", async () => {
    const definition = {
      id: "sleep",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 0,
      enabled: true,
      fields: [],
    };
    const makeRecord = (id: string, recordTime: string, remark: string) => ({
      id,
      householdId: "household",
      babyId: "baby-1",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      updatedBy: "caregiver",
      updatedByNickname: "妈妈",
      type: "sleep",
      recordTime,
      remark,
      fieldValues: {},
      recordTypeSnapshot: definition,
      status: "active",
      currentVersion: 1,
      updatedAt: recordTime,
    });
    const page1 = [
      makeRecord("rec-new", "2026-08-23T09:00:00.000Z", "第一页较新"),
      makeRecord("rec-old", "2026-08-22T09:00:00.000Z", "第一页较旧"),
    ];
    const page2 = [makeRecord("rec-older", "2026-08-21T09:00:00.000Z", "第二页记录")];
    const requested: string[] = [];
    seedSession();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (path.startsWith("/api/config?"))
        return new Response(
          JSON.stringify({ config: { householdId: "household", groupWindowMinutes: 5 } }),
        );
      if (path.startsWith("/api/babies?"))
        return new Response(JSON.stringify({ babies: [{ id: "baby-1", name: "团团" }] }));
      if (path.startsWith("/api/record-types?"))
        return new Response(JSON.stringify({ recordTypes: [definition] }));
      if (path.startsWith("/api/records?")) {
        requested.push(path);
        return path.includes("beforeTime=")
          ? new Response(JSON.stringify({ records: page2, hasMore: false }))
          : new Response(JSON.stringify({ records: page1, hasMore: true }));
      }
      throw new Error(`unexpected request: ${path}`);
    });

    render(<App />);
    await screen.findByRole("heading", { name: "记录时间线" });
    expect(await screen.findByText(/第一页较新/)).toBeTruthy();
    expect(screen.queryByText(/第二页记录/)).toBeNull();

    fireEvent.click(await screen.findByRole("button", { name: "加载更早的记录" }));

    expect(await screen.findByText(/第二页记录/)).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("加载更早的记录")).toBeNull());
    const pageTwoRequest = requested.find((url) => url.includes("beforeTime="));
    expect(pageTwoRequest).toBeTruthy();
    expect(pageTwoRequest).toContain("beforeTime=2026-08-22T09%3A00%3A00.000Z");
    expect(pageTwoRequest).toContain("beforeId=rec-old");
  });
});
