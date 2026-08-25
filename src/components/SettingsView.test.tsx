// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Baby, HouseholdConfig, RecordTypeDefinition, Session } from "../types/app";
import SettingsView from "./SettingsView";

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

const config: HouseholdConfig = {
  householdId: "household",
  groupWindowMinutes: 5,
};

const recordTypes: RecordTypeDefinition[] = [
  {
    id: "medicine-id",
    typeKey: "medicine",
    name: "用药",
    icon: "favorite",
    sortOrder: 0,
    enabled: true,
    fields: [
      {
        id: "dose-id",
        fieldKey: "dose",
        name: "剂量",
        kind: "number",
        required: true,
        unit: "ml",
        step: 0.5,
        sortOrder: 0,
        enabled: true,
        options: [],
      },
      {
        id: "method-id",
        fieldKey: "method",
        name: "方式",
        kind: "dictionary",
        required: false,
        sortOrder: 1,
        enabled: true,
        options: [
          {
            id: "oral-id",
            optionKey: "oral",
            label: "口服",
            sortOrder: 0,
            enabled: true,
            isDefault: false,
          },
        ],
      },
    ],
  },
];

function deferredResponse(): {
  promise: Promise<Response>;
  resolve: (response: Response) => void;
} {
  let resolve!: (response: Response) => void;
  return {
    promise: new Promise<Response>((next) => {
      resolve = next;
    }),
    resolve,
  };
}

function SettingsHarness({ initialRecordTypes }: { initialRecordTypes: RecordTypeDefinition[] }) {
  const [currentRecordTypes, setCurrentRecordTypes] = useState(initialRecordTypes);
  return (
    <SettingsView
      config={config}
      onAddRecordType={() => undefined}
      onConfigChange={() => undefined}
      onRecordTypesChange={setCurrentRecordTypes}
      recordTypes={currentRecordTypes}
      session={session}
    />
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("动态记录设置", () => {
  it("空目录显示明确提示和新增入口", () => {
    const onAddRecordType = vi.fn();

    render(
      <SettingsView
        config={config}
        onAddRecordType={onAddRecordType}
        onConfigChange={() => undefined}
        onRecordTypesChange={() => undefined}
        recordTypes={[]}
        session={session}
      />,
    );

    expect(screen.getByText("暂无记录类型")).toBeTruthy();
    expect(screen.getByText("ABC123")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "新增记录类型" }));
    expect(onAddRecordType).toHaveBeenCalledOnce();
  });

  it("宝宝列表只允许删除非最后一个宝宝，并显示级联删除提示", async () => {
    const babies: Baby[] = [
      { id: "baby-1", name: "宝宝甲" },
      { id: "baby-2", name: "宝宝乙" },
    ];
    const onDeleteBaby = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <SettingsView
        babies={[babies[0]]}
        babyId="baby-1"
        config={config}
        onAddRecordType={() => undefined}
        onConfigChange={() => undefined}
        onDeleteBaby={onDeleteBaby}
        onRecordTypesChange={() => undefined}
        recordTypes={[]}
        session={session}
      />,
    );

    expect((screen.getByRole("button", { name: "删除宝宝甲" }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    rerender(
      <SettingsView
        babies={babies}
        babyId="baby-1"
        config={config}
        onAddRecordType={() => undefined}
        onConfigChange={() => undefined}
        onDeleteBaby={onDeleteBaby}
        onRecordTypesChange={() => undefined}
        recordTypes={[]}
        session={session}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "删除宝宝甲" }));
    expect(screen.getByText("删除后将同时删除“宝宝甲”的全部记录，且无法恢复。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^删除宝宝$/ }));

    await waitFor(() => expect(onDeleteBaby).toHaveBeenCalledWith(babies[0]));
  });

  it("并发切换不同类型时按最新状态合并逆序响应", async () => {
    const sleepType: RecordTypeDefinition = {
      id: "sleep-id",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 1,
      enabled: true,
      fields: [],
    };
    const medicineResponse = deferredResponse();
    const sleepResponse = deferredResponse();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const path =
        typeof input === "string" ? input : input instanceof Request ? input.url : input.href;
      return path.endsWith("medicine-id") ? medicineResponse.promise : sleepResponse.promise;
    });

    render(<SettingsHarness initialRecordTypes={[recordTypes[0], sleepType]} />);
    fireEvent.click(screen.getByRole("button", { name: "停用用药" }));
    fireEvent.click(screen.getByRole("button", { name: "停用睡眠" }));

    sleepResponse.resolve(
      new Response(JSON.stringify({ recordType: { ...sleepType, enabled: false } })),
    );
    await screen.findByRole("button", { name: "启用睡眠" });
    medicineResponse.resolve(
      new Response(JSON.stringify({ recordType: { ...recordTypes[0], enabled: false } })),
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "启用用药" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "启用睡眠" })).toBeTruthy();
    });
  });

  it("从设置页新增类型，并可停用已有类型而不删除定义", async () => {
    const onAddRecordType = vi.fn();
    let currentRecordTypes = recordTypes;
    const onRecordTypesChange = vi.fn(
      (update: (current: RecordTypeDefinition[]) => RecordTypeDefinition[]) => {
        currentRecordTypes = update(currentRecordTypes);
      },
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          recordType: { ...recordTypes[0], enabled: false },
        }),
      ),
    );

    render(
      <SettingsView
        config={config}
        onAddRecordType={onAddRecordType}
        onConfigChange={() => undefined}
        onRecordTypesChange={onRecordTypesChange}
        recordTypes={recordTypes}
        session={session}
      />,
    );

    expect(screen.getByText("剂量")).toBeTruthy();
    expect(screen.getByText("数值")).toBeTruthy();
    expect(screen.getByText("单位 ml")).toBeTruthy();
    expect(screen.getByText("必填")).toBeTruthy();
    expect(screen.getByText("数值").closest(".MuiChip-root")?.className).toContain(
      "MuiChip-colorPrimary",
    );
    expect(screen.getByText("必填").closest(".MuiChip-root")?.className).toContain(
      "MuiChip-colorError",
    );
    expect(screen.getByText("口服").closest("li")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "新增记录类型" }));
    expect(onAddRecordType).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "停用用药" }));
    await waitFor(() => expect(onRecordTypesChange).toHaveBeenCalledOnce());
    expect(currentRecordTypes).toEqual([
      expect.objectContaining({ id: "medicine-id", enabled: false }),
    ]);
    const request = vi.mocked(globalThis.fetch).mock.calls[0];
    expect(request[0]).toBe("/api/record-types/medicine-id");
    expect(JSON.parse(request[1]?.body as string)).toMatchObject({
      householdId: "household",
      enabled: false,
    });
  });

  it("可以分别停用字段和字典选项并保留定义", async () => {
    let currentRecordTypes = recordTypes;
    const onRecordTypesChange = vi.fn(
      (update: (current: RecordTypeDefinition[]) => RecordTypeDefinition[]) => {
        currentRecordTypes = update(currentRecordTypes);
      },
    );
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const path =
        typeof input === "string" ? input : input instanceof Request ? input.url : input.href;
      if (path === "/api/record-fields/dose-id") {
        return new Response(
          JSON.stringify({
            recordType: {
              ...recordTypes[0],
              fields: recordTypes[0].fields.map((field) =>
                field.id === "dose-id" ? { ...field, enabled: false } : field,
              ),
            },
          }),
        );
      }
      return new Response(
        JSON.stringify({
          recordType: {
            ...recordTypes[0],
            fields: recordTypes[0].fields.map((field) =>
              field.id === "method-id"
                ? {
                    ...field,
                    options: field.options.map((option) => ({ ...option, enabled: false })),
                  }
                : field,
            ),
          },
        }),
      );
    });
    render(
      <SettingsView
        config={config}
        onAddRecordType={() => undefined}
        onConfigChange={() => undefined}
        onRecordTypesChange={onRecordTypesChange}
        recordTypes={recordTypes}
        session={session}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "停用字段剂量" }));
    await waitFor(() => expect(onRecordTypesChange).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "停用选项口服" }));
    await waitFor(() => expect(onRecordTypesChange).toHaveBeenCalledTimes(2));

    expect(fetchMock.mock.calls.map((request) => request[0])).toEqual([
      "/api/record-fields/dose-id",
      "/api/record-field-options/oral-id",
    ]);
    expect(currentRecordTypes).toEqual([
      expect.objectContaining({
        fields: expect.arrayContaining([
          expect.objectContaining({
            id: "method-id",
            options: [expect.objectContaining({ id: "oral-id", enabled: false })],
          }),
        ]),
      }),
    ]);
  });

  it("并发切换同一类型的字段和选项时只合并各自目标", async () => {
    const externalOption = {
      id: "external-id",
      optionKey: "external",
      label: "外用",
      sortOrder: 1,
      enabled: true,
      isDefault: false,
    };
    const concurrentType: RecordTypeDefinition = {
      ...recordTypes[0],
      fields: recordTypes[0].fields.map((field) =>
        field.id === "method-id"
          ? { ...field, options: [...field.options, externalOption] }
          : field,
      ),
    };
    const fieldResponse = deferredResponse();
    const optionResponse = deferredResponse();
    vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const path =
        typeof input === "string" ? input : input instanceof Request ? input.url : input.href;
      return path.includes("record-fields") ? fieldResponse.promise : optionResponse.promise;
    });

    render(<SettingsHarness initialRecordTypes={[concurrentType]} />);
    fireEvent.click(screen.getByRole("button", { name: "停用字段方式" }));
    fireEvent.click(screen.getByRole("button", { name: "停用选项口服" }));

    optionResponse.resolve(
      new Response(
        JSON.stringify({
          recordType: {
            ...concurrentType,
            fields: concurrentType.fields.map((field) =>
              field.id === "method-id"
                ? {
                    ...field,
                    options: field.options.map((option) =>
                      option.id === "oral-id" ? { ...option, enabled: false } : option,
                    ),
                  }
                : field,
            ),
          },
        }),
      ),
    );
    await screen.findByRole("button", { name: "启用选项口服" });
    fieldResponse.resolve(
      new Response(
        JSON.stringify({
          recordType: {
            ...concurrentType,
            fields: concurrentType.fields.map((field) =>
              field.id === "method-id" ? { ...field, enabled: false } : field,
            ),
          },
        }),
      ),
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "启用字段方式" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "启用选项口服" })).toBeTruthy();
    });
  });

  it("通过上移下移立即调整类型顺序并打开编辑入口", async () => {
    const sleepType: RecordTypeDefinition = {
      id: "sleep-id",
      typeKey: "sleep",
      name: "睡眠",
      icon: "bedtime",
      sortOrder: 1,
      enabled: true,
      fields: [],
    };
    const onEditRecordType = vi.fn();
    const onRecordTypesChange = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          recordTypes: [sleepType, recordTypes[0]],
        }),
      ),
    );

    render(
      <SettingsView
        config={config}
        onAddRecordType={() => undefined}
        onConfigChange={() => undefined}
        onEditRecordType={onEditRecordType}
        onRecordTypesChange={onRecordTypesChange}
        recordTypes={[recordTypes[0], sleepType]}
        session={session}
      />,
    );

    expect((screen.getByRole("button", { name: "上移用药" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole("button", { name: "下移睡眠" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "下移用药" }));
    await waitFor(() => expect(onRecordTypesChange).toHaveBeenCalledOnce());
    expect(onEditRecordType).not.toHaveBeenCalled();
    expect(vi.mocked(globalThis.fetch).mock.calls[0][0]).toBe("/api/record-types/medicine-id/move");
    fireEvent.click(screen.getByRole("button", { name: "编辑用药" }));
    expect(onEditRecordType).toHaveBeenCalledWith(recordTypes[0]);
  });

  it("永久删除前要求确认并从设置列表移除类型", async () => {
    const onRecordTypesChange = vi.fn();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ recordTypes: [] })),
    );
    render(
      <SettingsView
        config={config}
        onAddRecordType={() => undefined}
        onConfigChange={() => undefined}
        onRecordTypesChange={onRecordTypesChange}
        recordTypes={recordTypes}
        session={session}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "删除用药" }));
    expect(screen.getByRole("dialog", { name: "删除用药" })).toBeTruthy();
    expect(screen.getByText("删除后不会影响已经保存的记录。此操作无法撤销。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => expect(onRecordTypesChange).toHaveBeenCalledOnce());
    expect(vi.mocked(globalThis.fetch).mock.calls[0][0]).toBe("/api/record-types/medicine-id");
    expect(vi.mocked(globalThis.fetch).mock.calls[0][1]).toMatchObject({ method: "DELETE" });
  });
});
