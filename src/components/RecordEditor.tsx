import MenuItem from "@mui/material/MenuItem";
import {
  Box,
  Button,
  FormControl,
  FormHelperText,
  InputLabel,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import dayjs from "dayjs";
import { useMemo, useState } from "react";
import { ApiError, createRecord, updateRecord } from "../api";
import { useAppFeedback } from "./AppFeedback";
import NumberField from "./NumberField";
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
  initialType?: string;
  record?: RecordItem;
  snapshot?: RecordSnapshot;
  showHeader?: boolean;
  typeLocked?: boolean;
  onCancel: () => void;
  onSaved: (record: RecordItem) => void;
}

function toLocalInput(value: string): string {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 19);
}

function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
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
  return (
    field.options.find((option) => option.enabled && option.isDefault)?.optionKey ??
    (field.required ? field.options.find((option) => option.enabled)?.optionKey : undefined)
  );
}

function defaultData(definition: RecordTypeDefinition | undefined): RecordData {
  if (!definition) return {};
  return Object.fromEntries(
    definition.fields.flatMap((field): Array<[string, string | number]> => {
      if (!field.enabled) return [];
      if (field.kind === "dictionary") {
        const value = optionDefault(field);
        return value === undefined ? [] : [[field.fieldKey, value]];
      }
      return field.defaultValue === undefined ? [] : [[field.fieldKey, field.defaultValue]];
    }),
  );
}

function initialData(
  definition: RecordTypeDefinition | undefined,
  record?: RecordItem,
  snapshot?: RecordSnapshot,
): RecordData {
  if (snapshot?.fieldValues || record?.fieldValues) {
    return { ...(snapshot?.fieldValues ?? record?.fieldValues) };
  }
  return defaultData(definition);
}

function fieldLabel(field: RecordFieldDefinition): string {
  return field.unit ? `${field.name}（${field.unit}）` : field.name;
}

function followsStep(value: number, step: number): boolean {
  const quotient = value / step;
  return Math.abs(quotient - Math.round(quotient)) < 1e-9;
}

class RecordDataValidationError extends Error {
  readonly fieldKey: string;

  constructor(fieldKey: string, message: string) {
    super(message);
    this.fieldKey = fieldKey;
    this.name = "RecordDataValidationError";
  }
}

function normalizeRecordData(definition: RecordTypeDefinition, data: RecordData): RecordData {
  const normalized = { ...data };
  for (const field of definition.fields) {
    const value = normalized[field.fieldKey];
    if (
      field.enabled &&
      field.required &&
      (value === undefined || (typeof value === "string" && value.trim() === ""))
    ) {
      throw new RecordDataValidationError(field.fieldKey, `${field.name}为必填项`);
    }
    if (field.kind !== "number" || typeof value !== "string") continue;
    if (value.trim() === "") {
      delete normalized[field.fieldKey];
      continue;
    }
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) {
      throw new RecordDataValidationError(field.fieldKey, `${field.name}必须是数字`);
    }
    if (numberValue < 0) {
      throw new RecordDataValidationError(field.fieldKey, `${field.name}必须是大于等于 0 的数字`);
    }
    if (field.step !== undefined && !followsStep(numberValue, field.step)) {
      throw new RecordDataValidationError(
        field.fieldKey,
        `${field.name}必须按 ${field.step}${field.unit ? ` ${field.unit}` : ""} 步进填写`,
      );
    }
    normalized[field.fieldKey] = numberValue;
  }
  return normalized;
}

function FieldInput({
  field,
  value,
  onChange,
  error,
}: {
  field: RecordFieldDefinition;
  value: string | number | undefined;
  onChange: (value: string | number | undefined) => void;
  error?: string;
}) {
  const label = fieldLabel(field);
  const helper = error ?? (!field.enabled ? "字段已停用，只保留历史值" : undefined);
  if (field.kind === "dictionary") {
    const options = field.options.filter((option) => option.enabled || option.optionKey === value);
    return (
      <FormControl
        disabled={!field.enabled}
        error={Boolean(error)}
        fullWidth
        required={field.required && field.enabled}
        sx={{ minWidth: 0 }}
      >
        <InputLabel id={`record-field-${field.id}-label`}>{field.name}</InputLabel>
        <Select
          aria-label={field.name}
          label={field.name}
          labelId={`record-field-${field.id}-label`}
          renderValue={(selected) => {
            const selectedValue = String(selected ?? "");
            if (!selectedValue) return <em>不选择</em>;
            return (
              options.find((option) => option.optionKey === selectedValue)?.label ?? selectedValue
            );
          }}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          {!field.required && (
            <MenuItem value="">
              <em>不选择</em>
            </MenuItem>
          )}
          {options.map((option) => (
            <MenuItem disabled={!option.enabled} key={option.optionKey} value={option.optionKey}>
              {option.label}
              {!option.enabled ? "（已停用）" : ""}
            </MenuItem>
          ))}
        </Select>
        {helper && <FormHelperText>{helper}</FormHelperText>}
      </FormControl>
    );
  }
  if (field.kind === "number") {
    return (
      <NumberField
        aria-label={label}
        disabled={!field.enabled}
        error={Boolean(error)}
        helperText={helper}
        label={label}
        min={0}
        onChange={(next) => onChange(next || undefined)}
        required={field.required && field.enabled}
        step={field.step ?? "any"}
        sx={{ minWidth: 0 }}
        value={value ?? ""}
      />
    );
  }
  return (
    <TextField
      aria-label={label}
      disabled={!field.enabled}
      error={Boolean(error)}
      fullWidth
      helperText={helper}
      label={label}
      onChange={(event) => {
        const next = event.target.value;
        onChange(next || undefined);
      }}
      required={field.required && field.enabled}
      sx={{ minWidth: 0 }}
      type="text"
      value={value ?? ""}
    />
  );
}

export default function RecordEditor({
  session,
  babyId,
  recordTypes,
  initialType: initialTypeProp,
  record,
  snapshot,
  showHeader = true,
  typeLocked = false,
  onCancel,
  onSaved,
}: RecordEditorProps) {
  const { showSnackbar } = useAppFeedback();
  const availableTypes = useMemo(
    () => sortedTypes(recordTypes.filter((definition) => definition.enabled)),
    [recordTypes],
  );
  const snapshotDefinition = snapshot?.recordTypeSnapshot ?? record?.recordTypeSnapshot;
  const initialType =
    snapshotDefinition?.typeKey ??
    record?.type ??
    initialTypeProp ??
    availableTypes[0]?.typeKey ??
    "";
  const [type, setType] = useState(initialType);
  const definition = snapshotDefinition ?? typeFor(recordTypes, type);
  const [recordTime, setRecordTime] = useState(
    toLocalInput(snapshot?.recordTime ?? record?.recordTime ?? new Date().toISOString()),
  );
  const [data, setData] = useState<RecordData>(() => initialData(definition, record, snapshot));
  const [remark, setRemark] = useState(snapshot?.remark ?? record?.remark ?? "");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editing = Boolean(record);

  function setValue(key: string, value: string | number | undefined): void {
    if (fieldError === key) {
      setFieldError(null);
      setError("");
    }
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
    if (fieldError === "recordType") {
      setFieldError(null);
      setError("");
    }
  }

  function showError(message: string, field?: string): void {
    setError(message);
    setFieldError(field ?? null);
  }

  async function save(): Promise<void> {
    if (!recordTime) {
      showError("请选择记录时间", "recordTime");
      return;
    }
    if (!definition) {
      showError("记录类型不存在或已被移除", "recordType");
      return;
    }
    let fieldValues: RecordData;
    try {
      fieldValues = normalizeRecordData(definition, data);
    } catch (cause) {
      showError(
        cause instanceof Error ? cause.message : "数值格式无效",
        cause instanceof RecordDataValidationError ? cause.fieldKey : undefined,
      );
      return;
    }
    setSaving(true);
    setError("");
    setFieldError(null);
    try {
      const saved = record
        ? await updateRecord({
            id: record.id,
            householdId: session.householdId,
            expectedVersion: record.currentVersion,
            recordTime: fromLocalInput(recordTime),
            remark,
            fieldValues,
          })
        : await createRecord({
            householdId: session.householdId,
            babyId,
            type,
            recordTime: fromLocalInput(recordTime),
            remark,
            fieldValues,
          });
      showSnackbar(record ? "记录已保存" : "记录已添加", "success");
      onSaved(saved);
    } catch (cause) {
      showSnackbar(cause instanceof ApiError ? cause.message : "保存失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }

  const visibleFields = definition?.fields.filter(
    (field) => field.enabled || data[field.fieldKey] !== undefined,
  );

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <Stack spacing={3}>
        {showHeader && (
          <Box>
            <Typography color="text.secondary" variant="overline">
              {record ? `编辑 v${record.currentVersion}` : "新增记录"}
            </Typography>
            <Typography component="h2" variant="h5">
              {editing ? `编辑${definition?.name ?? "记录"}` : `新增${definition?.name ?? "记录"}`}
            </Typography>
          </Box>
        )}

        {!editing && !typeLocked && (
          <FormControl error={fieldError === "recordType"} fullWidth required>
            <InputLabel id="record-type-label">记录类型</InputLabel>
            <Select
              aria-label="记录类型"
              label="记录类型"
              labelId="record-type-label"
              value={type}
              onChange={(event) => changeType(event.target.value)}
            >
              {availableTypes.map((item) => (
                <MenuItem key={item.typeKey} value={item.typeKey}>
                  {item.name}
                </MenuItem>
              ))}
            </Select>
            {fieldError === "recordType" && <FormHelperText>{error}</FormHelperText>}
          </FormControl>
        )}

        <DateTimePicker
          label="记录时间"
          onChange={(value) => {
            setRecordTime(value?.isValid() ? value.format("YYYY-MM-DDTHH:mm:ss") : "");
            if (fieldError === "recordTime") {
              setFieldError(null);
              setError("");
            }
          }}
          timeSteps={{ hours: 1, minutes: 1, seconds: 1 }}
          slotProps={{
            textField: {
              error: fieldError === "recordTime",
              fullWidth: true,
              helperText: fieldError === "recordTime" ? error : undefined,
              required: true,
            },
          }}
          views={["year", "month", "day", "hours", "minutes", "seconds"]}
          value={recordTime ? dayjs(recordTime) : null}
        />
        {visibleFields && visibleFields.length > 0 && (
          <Stack spacing={2}>
            {visibleFields.map((field) => (
              <FieldInput
                field={field}
                key={field.id}
                value={data[field.fieldKey]}
                error={fieldError === field.fieldKey ? error : undefined}
                onChange={(value) => setValue(field.fieldKey, value)}
              />
            ))}
          </Stack>
        )}
        <TextField
          fullWidth
          label="备注"
          multiline
          minRows={3}
          value={remark}
          onChange={(event) => setRemark(event.target.value)}
        />

        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button onClick={onCancel} type="button">
            取消
          </Button>
          <Button disabled={saving} variant="contained" type="submit">
            {saving ? "保存中…" : "保存"}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
