import { NumberField } from "@base-ui/react/number-field";
import { Select } from "@base-ui/react/select";
import { useMemo, useState } from "react";
import { ApiError, createRecord, updateRecord } from "../api";
import type {
  HouseholdConfig,
  RecordData,
  RecordItem,
  RecordSnapshot,
  RecordType,
  Session,
} from "../types/app";

interface RecordEditorProps {
  session: Session;
  babyId: string;
  config: HouseholdConfig;
  record?: RecordItem;
  snapshot?: RecordSnapshot;
  onCancel: () => void;
  onSaved: (record: RecordItem) => void;
}

const typeLabels: Record<RecordType, string> = {
  feed: "喂养",
  diaper: "尿布",
  temperature: "体温",
  special_event: "特殊事件",
};

const fieldLabels: Record<string, string> = {
  breastMinutes: "亲喂（分钟）",
  bottleBreastMilkMl: "瓶喂母乳（ml）",
  formulaMl: "奶粉（ml）",
  waterMl: "喝水（ml）",
  solidCount: "辅食（次）",
  urineAmount: "小便量",
  stoolAmount: "大便量",
  stoolShape: "大便形状",
  stoolColor: "大便颜色",
  celsius: "体温（°C）",
  eventType: "事件类型",
};

function toLocalInput(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

const dictionaryFields = {
  diaper: {
    urineAmount: "diaper_amount",
    stoolAmount: "diaper_amount",
    stoolShape: "diaper_shape",
    stoolColor: "diaper_color",
  },
  special_event: {
    eventType: "special_event",
  },
} as const;

function defaultData(config: HouseholdConfig, type: RecordType): RecordData {
  const fields = dictionaryFields[type as keyof typeof dictionaryFields];
  if (!fields) return {};
  return Object.fromEntries(
    Object.entries(fields).flatMap(([field, kind]) => {
      const item = config.dictionaries[kind].find(
        (candidate) => candidate.enabled && candidate.isDefault,
      );
      return item ? [[field, item.itemKey]] : [];
    }),
  );
}

function initialData(
  config: HouseholdConfig,
  type: RecordType,
  record?: RecordItem,
  snapshot?: RecordSnapshot,
): RecordData {
  if (snapshot?.data ?? record?.data) return { ...(snapshot?.data ?? record?.data) };
  return defaultData(config, type);
}

function dictionaryOptions(
  config: HouseholdConfig,
  kind: "diaper_amount" | "diaper_shape" | "diaper_color" | "special_event",
  currentValue?: string,
) {
  return config.dictionaries[kind]
    .filter((item) => item.enabled || item.itemKey === currentValue)
    .map((item) => ({
      itemKey: item.itemKey,
      label: item.enabled ? item.label : `${item.label}（已停用）`,
      disabled: !item.enabled,
    }));
}

function NumberInputField({
  label,
  value,
  step,
  min = 0,
  onChange,
}: {
  label: string;
  value: number | undefined;
  step: number;
  min?: number;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <NumberField.Root
      className="field-stack"
      min={min}
      step={step}
      value={value ?? null}
      onValueChange={(next) => onChange(next ?? undefined)}
    >
      <label className="field-label">{label}</label>
      <NumberField.Group className="number-field-group">
        <NumberField.Decrement aria-label={`${label}减少`} className="step-button">
          <span aria-hidden="true" className="i-lucide-minus" />
        </NumberField.Decrement>
        <NumberField.Input aria-label={label} className="number-input" />
        <NumberField.Increment aria-label={`${label}增加`} className="step-button">
          <span aria-hidden="true" className="i-lucide-plus" />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}

function SelectField({
  label,
  value,
  placeholder,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  placeholder: string;
  options: { itemKey: string; label: string; disabled?: boolean }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="field-stack">
      <label className="field-label">{label}</label>
      <Select.Root
        itemToStringLabel={(itemKey) =>
          options.find((option) => option.itemKey === itemKey)?.label ?? String(itemKey)
        }
        value={value ?? null}
        onValueChange={(next) => onChange(String(next ?? ""))}
      >
        <Select.Trigger className="select-trigger" aria-label={label}>
          <Select.Value placeholder={placeholder} />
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
                    disabled={option.disabled}
                    key={option.itemKey}
                    value={option.itemKey}
                  >
                    <Select.ItemText>{option.label}</Select.ItemText>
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
    </div>
  );
}

export default function RecordEditor({
  session,
  babyId,
  config,
  record,
  snapshot,
  onCancel,
  onSaved,
}: RecordEditorProps) {
  const [type, setType] = useState<RecordType>(snapshot?.type ?? record?.type ?? "feed");
  const [occurredAt, setOccurredAt] = useState(
    toLocalInput(snapshot?.occurredAt ?? record?.occurredAt ?? new Date().toISOString()),
  );
  const [data, setData] = useState<RecordData>(() => initialData(config, type, record, snapshot));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const editing = Boolean(record);
  const versionsLabel = useMemo(() => {
    if (!record) return "新增记录";
    return snapshot ? `编辑 v${snapshot.version}` : `编辑 v${record.version}`;
  }, [record, snapshot]);

  function setValue(key: string, value: string | number | undefined): void {
    setData((current) => {
      const next = { ...current };
      if (value === undefined || value === "") delete next[key];
      else next[key] = value;
      return next;
    });
  }

  async function save(): Promise<void> {
    setSaving(true);
    setError("");
    try {
      const saved = record
        ? await updateRecord({
            id: record.id,
            householdId: session.householdId,
            caregiverId: session.caregiverId,
            expectedVersion: record.version,
            occurredAt: fromLocalInput(occurredAt),
            data,
          })
        : await createRecord({
            householdId: session.householdId,
            babyId,
            caregiverId: session.caregiverId,
            type,
            occurredAt: fromLocalInput(occurredAt),
            data,
          });
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="editor-form"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="editor-heading">
        <div>
          <p className="eyebrow">{versionsLabel}</p>
          <h2>{editing ? `编辑${typeLabels[type]}记录` : "新增记录"}</h2>
        </div>
        {editing && <span className="version-badge">v{record?.version}</span>}
      </div>

      {!editing && (
        <div className="field-stack">
          <label className="field-label" htmlFor="record-type">
            记录类型
          </label>
          <select
            className="native-select"
            id="record-type"
            value={type}
            onChange={(event) => {
              const nextType = event.target.value as RecordType;
              setType(nextType);
              setData(defaultData(config, nextType));
            }}
          >
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="field-stack">
        <label className="field-label" htmlFor="occurred-at">
          发生时间
        </label>
        <input
          className="text-input"
          id="occurred-at"
          required
          type="datetime-local"
          value={occurredAt}
          onChange={(event) => setOccurredAt(event.target.value)}
        />
      </div>

      {type === "feed" && (
        <div className="form-grid">
          <NumberInputField
            label={fieldLabels.breastMinutes}
            step={1}
            value={data.breastMinutes as number | undefined}
            onChange={(value) => setValue("breastMinutes", value)}
          />
          <NumberInputField
            label={fieldLabels.bottleBreastMilkMl}
            step={config.mlStep}
            value={data.bottleBreastMilkMl as number | undefined}
            onChange={(value) => setValue("bottleBreastMilkMl", value)}
          />
          <NumberInputField
            label={fieldLabels.formulaMl}
            step={config.mlStep}
            value={data.formulaMl as number | undefined}
            onChange={(value) => setValue("formulaMl", value)}
          />
          <NumberInputField
            label={fieldLabels.waterMl}
            step={config.mlStep}
            value={data.waterMl as number | undefined}
            onChange={(value) => setValue("waterMl", value)}
          />
          <NumberInputField
            label={fieldLabels.solidCount}
            step={1}
            value={data.solidCount as number | undefined}
            onChange={(value) => setValue("solidCount", value)}
          />
        </div>
      )}

      {type === "diaper" && (
        <div className="form-grid">
          <SelectField
            label={fieldLabels.urineAmount}
            value={data.urineAmount as string | undefined}
            placeholder="选择小便量"
            options={dictionaryOptions(config, "diaper_amount", data.urineAmount as string)}
            onChange={(value) => setValue("urineAmount", value)}
          />
          <SelectField
            label={fieldLabels.stoolAmount}
            value={data.stoolAmount as string | undefined}
            placeholder="选择大便量"
            options={dictionaryOptions(config, "diaper_amount", data.stoolAmount as string)}
            onChange={(value) => setValue("stoolAmount", value)}
          />
          <SelectField
            label={fieldLabels.stoolShape}
            value={data.stoolShape as string | undefined}
            placeholder="选择形状"
            options={dictionaryOptions(config, "diaper_shape", data.stoolShape as string)}
            onChange={(value) => setValue("stoolShape", value)}
          />
          <SelectField
            label={fieldLabels.stoolColor}
            value={data.stoolColor as string | undefined}
            placeholder="选择颜色"
            options={dictionaryOptions(config, "diaper_color", data.stoolColor as string)}
            onChange={(value) => setValue("stoolColor", value)}
          />
        </div>
      )}

      {type === "temperature" && (
        <NumberInputField
          label={fieldLabels.celsius}
          min={30}
          step={0.1}
          value={data.celsius as number | undefined}
          onChange={(value) => setValue("celsius", value)}
        />
      )}

      {type === "special_event" && (
        <SelectField
          label={fieldLabels.eventType}
          value={data.eventType as string | undefined}
          placeholder="选择事件类型"
          options={dictionaryOptions(config, "special_event", data.eventType as string)}
          onChange={(value) => setValue("eventType", value)}
        />
      )}

      <div className="field-stack">
        <label className="field-label" htmlFor="record-note">
          备注{type === "special_event" ? "（必填）" : ""}
        </label>
        <textarea
          className="text-input note-input"
          id="record-note"
          placeholder={type === "special_event" ? "用一句话记录这件事" : "没有备注也可以留空"}
          required={type === "special_event"}
          value={(data.note as string | undefined) ?? ""}
          onChange={(event) => setValue("note", event.target.value)}
        />
      </div>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      <div className="editor-actions">
        <button className="secondary-button" type="button" onClick={onCancel}>
          取消
        </button>
        <button className="primary-button" disabled={saving} type="submit">
          {saving ? "保存中…" : "保存"}
        </button>
      </div>
    </form>
  );
}
