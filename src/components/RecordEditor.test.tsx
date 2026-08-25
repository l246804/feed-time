// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render as testingRender,
  screen,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import AppThemeProvider from "../AppThemeProvider";
import RecordEditor from "./RecordEditor";
import type { RecordItem, RecordSnapshot, RecordTypeDefinition, Session } from "../types/app";

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

function render(ui: ReactElement) {
  return testingRender(ui, { wrapper: AppThemeProvider });
}

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

const recordTypes: RecordTypeDefinition[] = [
  {
    id: "formula",
    typeKey: "formula",
    name: "奶粉",
    icon: "local-drink",
    sortOrder: 0,
    enabled: true,
    fields: [
      {
        id: "formula-amount",
        fieldKey: "amountMl",
        name: "奶量",
        kind: "number",
        required: true,
        unit: "ml",
        step: 5,
        defaultValue: 10,
        sortOrder: 0,
        enabled: true,
        options: [],
      },
    ],
  },
  {
    id: "water",
    typeKey: "water",
    name: "喝水",
    icon: "water-drop",
    sortOrder: 1,
    enabled: true,
    fields: [
      {
        id: "water-amount",
        fieldKey: "amountMl",
        name: "水量",
        kind: "number",
        required: true,
        unit: "ml",
        step: 5,
        defaultValue: 10,
        sortOrder: 0,
        enabled: true,
        options: [],
      },
    ],
  },
  {
    id: "diaper",
    typeKey: "diaper",
    name: "尿布",
    icon: "inventory-2",
    sortOrder: 2,
    enabled: true,
    fields: [
      {
        id: "urine",
        fieldKey: "urineAmount",
        name: "小便量",
        kind: "dictionary",
        required: false,
        sortOrder: 0,
        enabled: true,
        options: [
          {
            id: "medium",
            optionKey: "medium",
            label: "中",
            sortOrder: 0,
            enabled: true,
            isDefault: true,
          },
        ],
      },
    ],
  },
];

describe("记录编辑器", () => {
  it("由服务端记录类型定义生成数值、文本和字典字段", () => {
    const medicineTypes: RecordTypeDefinition[] = [
      {
        id: "medicine",
        typeKey: "medicine",
        name: "用药",
        icon: "medication",
        sortOrder: 0,
        enabled: true,
        fields: [
          {
            id: "medicine-name",
            fieldKey: "medicineName",
            name: "药名",
            kind: "text",
            required: true,
            sortOrder: 0,
            enabled: true,
            options: [],
          },
          {
            id: "medicine-dose",
            fieldKey: "dose",
            name: "剂量",
            kind: "number",
            required: true,
            unit: "ml",
            step: 0.5,
            sortOrder: 1,
            enabled: true,
            options: [],
          },
          {
            id: "medicine-method",
            fieldKey: "method",
            name: "方式",
            kind: "dictionary",
            required: true,
            sortOrder: 2,
            enabled: true,
            options: [
              {
                id: "oral",
                optionKey: "oral",
                label: "口服",
                sortOrder: 0,
                enabled: true,
                isDefault: true,
              },
            ],
          },
        ],
      },
    ];
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={medicineTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    expect(screen.getByRole("textbox", { name: "药名" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "剂量（ml）" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "方式" }).textContent).toContain("口服");
    expect(screen.getByRole("textbox", { name: "备注" })).toBeTruthy();
  });

  it("新建数值记录带出类型定义中的默认值", () => {
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={recordTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    expect((screen.getByRole("spinbutton", { name: "奶量（ml）" }) as HTMLInputElement).value).toBe(
      "10",
    );
  });

  it("记录字段使用单列布局并占满表单宽度", () => {
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={recordTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    const field = screen.getByRole("spinbutton", { name: "奶量（ml）" });
    const fieldLayout = field.closest(".MuiFormControl-root")?.parentElement;
    expect(fieldLayout).toBeTruthy();
    expect(getComputedStyle(fieldLayout as HTMLElement).display).toBe("flex");
    expect(getComputedStyle(fieldLayout as HTMLElement).flexDirection).toBe("column");
  });

  it("日期选择器使用中文操作文本", () => {
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={recordTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    const pickerButton = screen.getByRole("button", { name: /Choose date|选择日期/ });
    fireEvent.click(pickerButton);
    const pickerDialog = screen.getByRole("dialog");

    expect(within(pickerDialog).getByRole("button", { name: "取消" })).toBeTruthy();
    expect(within(pickerDialog).getByRole("button", { name: "确认" })).toBeTruthy();
    expect(within(pickerDialog).queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("记录时间可以编辑到每一秒", () => {
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={recordTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    expect(screen.getByRole("spinbutton", { name: "秒" })).toBeTruthy();
  });

  it("数字输入支持小数值", () => {
    const numberTypes: RecordTypeDefinition[] = [
      {
        ...recordTypes[0],
        fields: [{ ...recordTypes[0].fields[0], step: 0.1, defaultValue: undefined }],
      },
    ];
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={numberTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    const input = screen.getByRole("spinbutton", { name: "奶量（ml）" }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "36.5" } });

    expect(input.value).toBe("36.5");
  });

  it("保存前拒绝不符合步进的数值", () => {
    const numberTypes: RecordTypeDefinition[] = [
      {
        ...recordTypes[0],
        fields: [{ ...recordTypes[0].fields[0], step: 0.1, defaultValue: undefined }],
      },
    ];
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={numberTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    fireEvent.change(screen.getByRole("spinbutton", { name: "奶量（ml）" }), {
      target: { value: "36.05" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(screen.getByText("奶量必须按 0.1 ml 步进填写")).toBeTruthy();
    expect(
      screen.getByRole("spinbutton", { name: "奶量（ml）" }).getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("切换类型时使用对应字典默认项", () => {
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={recordTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "记录类型" }));
    fireEvent.click(screen.getByRole("option", { name: "尿布" }));

    expect(screen.getByRole("combobox", { name: "小便量" }).textContent).toContain("中");
  });

  it("可选字典没有显式默认项时保持未选择", () => {
    const optionalDictionaryTypes: RecordTypeDefinition[] = [
      {
        id: "medicine",
        typeKey: "medicine",
        name: "用药",
        icon: "medication",
        sortOrder: 0,
        enabled: true,
        fields: [
          {
            id: "method",
            fieldKey: "method",
            name: "方式",
            kind: "dictionary",
            required: false,
            sortOrder: 0,
            enabled: true,
            options: [
              {
                id: "oral",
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
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={optionalDictionaryTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    expect(screen.getByRole("combobox", { name: "方式" }).textContent).toContain("不选择");
    expect(screen.getByRole("combobox", { name: "方式" }).textContent).not.toContain("口服");
  });

  it("必填字典默认选择第一个可用选项", () => {
    const requiredDictionaryTypes: RecordTypeDefinition[] = [
      {
        id: "medicine",
        typeKey: "medicine",
        name: "用药",
        icon: "medication",
        sortOrder: 0,
        enabled: true,
        fields: [
          {
            id: "method",
            fieldKey: "method",
            name: "方式",
            kind: "dictionary",
            required: true,
            sortOrder: 0,
            enabled: true,
            options: [
              {
                id: "oral",
                optionKey: "oral",
                label: "口服",
                sortOrder: 0,
                enabled: true,
                isDefault: false,
              },
              {
                id: "external",
                optionKey: "external",
                label: "外用",
                sortOrder: 1,
                enabled: true,
                isDefault: false,
              },
            ],
          },
        ],
      },
    ];
    render(
      <RecordEditor
        babyId="baby"
        recordTypes={requiredDictionaryTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    const select = screen.getByRole("combobox", { name: "方式" });
    expect(select.textContent).toContain("口服");
    fireEvent.mouseDown(select);
    expect(screen.queryByRole("option", { name: "不选择" })).toBeNull();
  });

  it("历史记录编辑使用自身快照，不受当前类型停用状态影响", () => {
    const disabledTypes: RecordTypeDefinition[] = [
      {
        ...recordTypes[0],
        fields: recordTypes[0].fields.map((field) => ({ ...field, enabled: false })),
      },
    ];
    const record: RecordItem = {
      id: "record",
      householdId: "household",
      babyId: "baby",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      updatedBy: "caregiver",
      updatedByNickname: "妈妈",
      type: "formula",
      recordTime: "2026-08-23T08:00:00.000Z",
      remark: "历史记录",
      fieldValues: { amountMl: 60 },
      recordTypeSnapshot: recordTypes[0],
      status: "active",
      currentVersion: 1,
      updatedAt: "2026-08-23T08:00:00.000Z",
    };
    render(
      <RecordEditor
        babyId="baby"
        record={record}
        recordTypes={disabledTypes}
        onCancel={() => undefined}
        onSaved={() => undefined}
        session={session}
      />,
    );

    expect(
      (screen.getByRole("spinbutton", { name: "奶量（ml）" }) as HTMLInputElement).disabled,
    ).toBe(false);
    expect(screen.queryByText("字段已停用，只保留历史值")).toBeNull();
  });

  it("以历史版本编辑时预填历史版本的记录时间", () => {
    const record: RecordItem = {
      id: "record",
      householdId: "household",
      babyId: "baby",
      caregiverId: "caregiver",
      caregiverNickname: "妈妈",
      updatedBy: "caregiver",
      updatedByNickname: "妈妈",
      type: "formula",
      recordTime: "2026-08-23T08:00:00.000Z",
      remark: "当前记录",
      fieldValues: { amountMl: 60 },
      recordTypeSnapshot: recordTypes[0],
      status: "active",
      currentVersion: 2,
      updatedAt: "2026-08-23T08:00:00.000Z",
    };
    const snapshot: RecordSnapshot = {
      id: "revision-1",
      recordId: record.id,
      version: 1,
      type: record.type,
      recordTime: "2026-08-23T07:55:00.000Z",
      remark: "历史记录",
      fieldValues: { amountMl: 55 },
      recordTypeSnapshot: recordTypes[0],
    };
    render(
      <RecordEditor
        babyId={record.babyId}
        onCancel={() => undefined}
        onSaved={() => undefined}
        record={record}
        recordTypes={recordTypes}
        session={session}
        snapshot={snapshot}
      />,
    );

    expect(screen.getByRole("spinbutton", { name: "分" }).getAttribute("aria-valuenow")).toBe("55");
  });
});
