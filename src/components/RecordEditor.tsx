import { Button } from "@base-ui/react/button";
import { NumberField } from "@base-ui/react/number-field";
import { Select } from "@base-ui/react/select";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { useEffect, useMemo, useState } from "react";
import { ApiError, createRecord, updateRecord } from "../api";
import { recordTypeIconClass } from "../domain/record-catalog";
import type {
  RecordData,
  RecordFieldDefinition,
  RecordItem,
  RecordSnapshot,
  RecordTypeDefinition,
  Session,
} from "../types/app";

interface RecordEditorProps {
  session: Session;
  babyId: string;
  recordTypes: RecordTypeDefinition[];
  record?: RecordItem;
  snapshot?: RecordSnapshot;
  flow?: boolean;
  onCancel: () => void;
  onSaved: (record: RecordItem) => void;
}

function toLocalInput(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

function flowStepFromLocation(): number {
  if (typeof window === "undefined") return 0;
  return new URL(window.location.href).searchParams.get("step") === "details" ? 1 : 0;
}

function flowStepUrl(step: number): string {
  const url = new URL(window.location.href);
  if (step === 1) url.searchParams.set("step", "details");
  else url.searchParams.delete("step");
  return `${url.pathname}${url.search}${url.hash}`;
}

function sortedTypes(recordTypes: RecordTypeDefinition[]): RecordTypeDefinition[] {
  return [...recordTypes].sort(
    (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
  );
}

function typeFor(
  recordTypes: RecordTypeDefinition[],
  typeKey: string | undefined,
): RecordTypeDefinition | undefined {
  return recordTypes.find((definition) => definition.typeKey === typeKey);
}

function optionDefault(field: RecordFieldDefinition): string | undefined {
  const explicit = field.defaultValue;
  if (typeof explicit === "string") {
    const found = field.options.find(
      (option) => option.optionKey === explicit || option.label === explicit,
    );
    if (found?.enabled) return found.optionKey;
  }
  return field.options.find((option) => option.enabled && option.isDefault)?.optionKey;
}

function defaultData(definition: RecordTypeDefinition | undefined): RecordData {
  if (!definition) return {};
  return Object.fromEntries(
    definition.fields.flatMap((field) => {
      if (!field.enabled) return [];
      if (field.kind === "dictionary") {
        const value = optionDefault(field);
        return value === undefined ? [] : [[field.fieldKey, value]];
      }
      if (field.defaultValue === undefined) return [];
      return [[field.fieldKey, field.defaultValue]];
    }),
  );
}

function initialData(
  definition: RecordTypeDefinition | undefined,
  record?: RecordItem,
  snapshot?: RecordSnapshot,
): RecordData {
  if (snapshot?.fieldValues ?? record?.fieldValues ?? snapshot?.data ?? record?.data) {
    return {
      ...(snapshot?.fieldValues ?? record?.fieldValues ?? snapshot?.data ?? record?.data),
    };
  }
  return defaultData(definition);
}

function fieldLabel(field: RecordFieldDefinition): string {
  return field.unit ? `${field.name}（${field.unit}）` : field.name;
}

function NumberInputField({
  field,
  value,
  onChange,
}: {
  field: RecordFieldDefinition;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  const label = fieldLabel(field);
  return (
    <NumberField.Root
      className="field-stack"
      disabled={!field.enabled}
      min={0}
      step={field.step ?? 1}
      value={value ?? null}
      onValueChange={(next) => onChange(next ?? undefined)}
    >
      <label className="field-label">
        {label}
        {field.enabled ? (field.required ? "（必填）" : "") : "（已停用）"}
      </label>
      <NumberField.Group className="number-field-group">
        <NumberField.Decrement aria-label={`${label}减少`} className="step-button">
          <span aria-hidden="true" className="i-lucide-minus" />
        </NumberField.Decrement>
        <NumberField.Input
          aria-label={label}
          className="number-input"
          required={field.required && field.enabled}
        />
        <NumberField.Increment aria-label={`${label}增加`} className="step-button">
          <span aria-hidden="true" className="i-lucide-plus" />
        </NumberField.Increment>
      </NumberField.Group>
      {!field.enabled && <span className="field-hint">字段已停用，只保留历史值</span>}
    </NumberField.Root>
  );
}

function TextInputField({
  field,
  value,
  onChange,
}: {
  field: RecordFieldDefinition;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  return (
    <div className="field-stack">
      <label className="field-label" htmlFor={`record-field-${field.id}`}>
        {field.name}
        {field.enabled ? (field.required ? "（必填）" : "") : "（已停用）"}
      </label>
      <input
        aria-label={field.name}
        className="text-input"
        disabled={!field.enabled}
        id={`record-field-${field.id}`}
        required={field.required && field.enabled}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || undefined)}
      />
      {!field.enabled && <span className="field-hint">字段已停用，只保留历史值</span>}
    </div>
  );
}

function SelectField({
  field,
  value,
  onChange,
}: {
  field: RecordFieldDefinition;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const options = field.options.filter((option) => option.enabled || option.optionKey === value);
  return (
    <div className="field-stack">
      <label className="field-label">
        {field.name}
        {field.enabled ? (field.required ? "（必填）" : "") : "（已停用）"}
      </label>
      <Select.Root
        disabled={!field.enabled}
        itemToStringLabel={(optionKey) =>
          options.find((option) => option.optionKey === optionKey)?.label ?? String(optionKey)
        }
        value={value ?? null}
        onValueChange={(next) => onChange(next === null ? undefined : String(next))}
      >
        <Select.Trigger className="select-trigger" aria-label={field.name}>
          <Select.Value className="select-value" placeholder={`选择${field.name}`} />
          <Select.Icon>
            <span aria-hidden="true" className="i-lucide-chevron-down" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner className="select-positioner" sideOffset={4}>
            <Select.Popup className="select-popup">
              <Select.List>
                {options.map((option) => (
                  <Select.Item
                    className="select-item"
                    disabled={!option.enabled}
                    key={option.optionKey}
                    value={option.optionKey}
                  >
                    <Select.ItemText>
                      {option.label}
                      {option.enabled ? "" : "（已停用）"}
                    </Select.ItemText>
                    <Select.ItemIndicator>
                      <span aria-hidden="true" className="i-lucide-check" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      {!field.enabled && <span className="field-hint">字段已停用，只保留历史值</span>}
    </div>
  );
}

function RecordTypePicker({
  recordTypes,
  value,
  onChange,
}: {
  recordTypes: RecordTypeDefinition[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field-stack">
      <span className="field-label">记录类型</span>
      <ToggleGroup
        aria-label="记录类型"
        className="record-type-segments"
        value={value ? [value] : []}
        onValueChange={(next) => {
          if (next[0]) onChange(String(next[0]));
        }}
      >
        {recordTypes.map((definition) => (
          <Toggle
            className="record-type-segment"
            key={definition.typeKey}
            value={definition.typeKey}
          >
            <span aria-hidden="true" className={recordTypeIconClass(definition.icon)} />
            <span>{definition.name}</span>
          </Toggle>
        ))}
      </ToggleGroup>
      <span className="field-hint">左右滑动查看更多类型</span>
    </div>
  );
}

export default function RecordEditor({
  session,
  babyId,
  recordTypes,
  record,
  snapshot,
  flow = false,
  onCancel,
  onSaved,
}: RecordEditorProps) {
  const availableTypes = useMemo(
    () => sortedTypes(recordTypes.filter((definition) => definition.enabled)),
    [recordTypes],
  );
  const snapshotDefinition = snapshot?.recordTypeSnapshot ?? record?.recordTypeSnapshot;
  const initialType =
    snapshotDefinition?.typeKey ??
    snapshot?.type ??
    record?.type ??
    availableTypes[0]?.typeKey ??
    "";
  const [type, setType] = useState(initialType);
  const definition = snapshotDefinition ?? typeFor(recordTypes, type);
  const [recordTime, setRecordTime] = useState(
    toLocalInput(
      snapshot?.recordTime ??
        record?.recordTime ??
        snapshot?.occurredAt ??
        record?.occurredAt ??
        new Date().toISOString(),
    ),
  );
  const [data, setData] = useState<RecordData>(() =>
    initialData(snapshotDefinition ?? typeFor(recordTypes, initialType), record, snapshot),
  );
  const [remark, setRemark] = useState(
    snapshot?.remark ??
      record?.remark ??
      (typeof snapshot?.data?.note === "string" ? snapshot.data.note : undefined) ??
      (typeof record?.data?.note === "string" ? record.data.note : ""),
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [flowStep, setFlowStep] = useState(flow ? flowStepFromLocation : 0);

  const editing = Boolean(record);
  const flowTypeStep = flow && !editing && flowStep === 0;
  const versionsLabel = useMemo(() => {
    if (!record) return "新增记录";
    return snapshot
      ? `编辑 v${snapshot.version}`
      : `编辑 v${record.currentVersion ?? record.version}`;
  }, [record, snapshot]);

  useEffect(() => {
    if (!flow || editing) return;
    function handlePopState(): void {
      setFlowStep(flowStepFromLocation());
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [flow, editing]);

  function setValue(key: string, value: string | number | undefined): void {
    setData((current) => {
      const next = { ...current };
      if (value === undefined || value === "") delete next[key];
      else next[key] = value;
      return next;
    });
  }

  function changeType(nextType: string): void {
    setType(nextType);
    setData(defaultData(typeFor(recordTypes, nextType)));
  }

  function advanceFlow(): void {
    if (!type) {
      setError("请先选择记录类型");
      return;
    }
    if (window.history.state?.recordFlow) {
      const currentState = window.history.state;
      window.history.pushState(
        currentState ? { ...currentState, recordStep: "details" } : { recordStep: "details" },
        "",
        flowStepUrl(1),
      );
    }
    setError("");
    setFlowStep(1);
  }

  function retreatFlow(): void {
    if (window.history.state?.recordFlow) {
      window.history.back();
      return;
    }
    window.history.replaceState(window.history.state, "", flowStepUrl(0));
    setFlowStep(0);
  }

  async function save(): Promise<void> {
    if (!definition) {
      setError("记录类型不存在或已被移除");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = record
        ? await updateRecord({
            id: record.id,
            householdId: session.householdId,
            caregiverId: session.caregiverId,
            expectedVersion: record.currentVersion ?? record.version,
            recordTime: fromLocalInput(recordTime),
            remark,
            fieldValues: data,
          })
        : await createRecord({
            householdId: session.householdId,
            babyId,
            caregiverId: session.caregiverId,
            type,
            recordTime: fromLocalInput(recordTime),
            remark,
            fieldValues: data,
          });
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  const visibleFields = definition?.fields.filter(
    (field) => field.enabled || data[field.fieldKey] !== undefined,
  );

  return (
    <form
      className={`editor-form ${flow && !editing ? "record-flow-form" : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        if (flowTypeStep) {
          advanceFlow();
          return;
        }
        void save();
      }}
    >
      <div className="editor-heading">
        <div>
          <p className="eyebrow">
            {flow && !editing ? `第 ${flowStep + 1} 步 / 2` : versionsLabel}
          </p>
          <h2>
            {flow && !editing
              ? flowTypeStep
                ? "选择记录类型"
                : `填写${definition?.name ?? "记录"}详情`
              : editing
                ? `编辑${definition?.name ?? "记录"}`
                : "新增记录"}
          </h2>
          {flow && !editing && flowTypeStep && (
            <p className="muted-text">先选择一种记录类型，再填写具体内容。</p>
          )}
        </div>
        {editing && <span className="version-badge">v{record?.version}</span>}
      </div>

      {!editing && flowTypeStep && (
        <RecordTypePicker recordTypes={availableTypes} value={type} onChange={changeType} />
      )}

      {!editing && !flow && (
        <Select.Root
          itemToStringLabel={(key) => typeFor(availableTypes, String(key))?.name ?? String(key)}
          value={type || null}
          onValueChange={(next) => {
            if (next !== null) changeType(String(next));
          }}
        >
          <Select.Trigger className="select-trigger" aria-label="记录类型">
            <Select.Value className="select-value" placeholder="选择记录类型" />
            <Select.Icon>
              <span aria-hidden="true" className="i-lucide-chevron-down" />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner className="select-positioner" sideOffset={4}>
              <Select.Popup className="select-popup">
                <Select.List>
                  {availableTypes.map((item) => (
                    <Select.Item className="select-item" key={item.typeKey} value={item.typeKey}>
                      <Select.ItemText>{item.name}</Select.ItemText>
                      <Select.ItemIndicator>
                        <span aria-hidden="true" className="i-lucide-check" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      )}

      {!flowTypeStep && (
        <>
          <div className="field-stack">
            <label className="field-label" htmlFor="record-time">
              记录时间
            </label>
            <div className="date-input-wrap">
              <span aria-hidden="true" className="i-lucide-calendar-clock date-input-icon" />
              <input
                className="text-input date-input"
                id="record-time"
                required
                type="datetime-local"
                value={recordTime}
                onChange={(event) => setRecordTime(event.target.value)}
              />
            </div>
            <span className="field-hint">默认当前时间，可修改为补记时间</span>
          </div>

          {visibleFields && visibleFields.length > 0 && (
            <div className="form-grid record-fields-grid">
              {visibleFields.map((field) => {
                if (field.kind === "number") {
                  return (
                    <NumberInputField
                      field={field}
                      key={field.id}
                      value={data[field.fieldKey] as number | undefined}
                      onChange={(value) => setValue(field.fieldKey, value)}
                    />
                  );
                }
                if (field.kind === "text") {
                  return (
                    <TextInputField
                      field={field}
                      key={field.id}
                      value={data[field.fieldKey] as string | undefined}
                      onChange={(value) => setValue(field.fieldKey, value)}
                    />
                  );
                }
                return (
                  <SelectField
                    field={field}
                    key={field.id}
                    value={data[field.fieldKey] as string | undefined}
                    onChange={(value) => setValue(field.fieldKey, value)}
                  />
                );
              })}
            </div>
          )}

          <div className="field-stack">
            <label className="field-label" htmlFor="record-remark">
              备注（可选）
            </label>
            <textarea
              aria-label="备注（可选）"
              className="text-input note-input"
              id="record-remark"
              placeholder="补充当时的情况，方便家人理解"
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
            />
          </div>
        </>
      )}

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      <div className={`editor-actions ${flow && !editing ? "record-flow-actions" : ""}`}>
        {flow && !editing && flowStep === 1 ? (
          <Button className="secondary-button" type="button" onClick={retreatFlow}>
            <span aria-hidden="true" className="i-lucide-arrow-left" />
            上一步
          </Button>
        ) : (
          <Button className="secondary-button" type="button" onClick={onCancel}>
            <span aria-hidden="true" className="i-lucide-arrow-left" />
            {flow && !editing ? "返回时间线" : "取消"}
          </Button>
        )}
        <Button className="primary-button" disabled={saving || !type} type="submit">
          {flowTypeStep ? "下一步" : saving ? "保存中…" : "保存"}
          <span
            aria-hidden="true"
            className={flowTypeStep ? "i-lucide-arrow-right" : "i-lucide-check"}
          />
        </Button>
      </div>
    </form>
  );
}
