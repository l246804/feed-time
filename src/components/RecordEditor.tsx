import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CheckIcon from "@mui/icons-material/Check";
import MenuItem from "@mui/material/MenuItem";
import {
  Alert,
  Box,
  Button,
  FormControl,
  FormHelperText,
  InputLabel,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { DateTimePicker } from "@mui/x-date-pickers/DateTimePicker";
import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { ApiError, createRecord, updateRecord } from "../api";
import RecordTypeIcon from "./RecordTypeIcon";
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
  return field.options.find((option) => option.enabled && option.isDefault)?.optionKey;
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

function normalizeRecordData(definition: RecordTypeDefinition, data: RecordData): RecordData {
  const normalized = { ...data };
  for (const field of definition.fields) {
    const value = normalized[field.fieldKey];
    if (field.kind !== "number" || typeof value !== "string") continue;
    if (value.trim() === "") {
      delete normalized[field.fieldKey];
      continue;
    }
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) {
      throw new Error(`${field.name}必须是数字`);
    }
    if (numberValue < 0) {
      throw new Error(`${field.name}必须是大于等于 0 的数字`);
    }
    if (field.step !== undefined && !followsStep(numberValue, field.step)) {
      throw new Error(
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
}: {
  field: RecordFieldDefinition;
  value: string | number | undefined;
  onChange: (value: string | number | undefined) => void;
}) {
  const label = fieldLabel(field);
  const helper = !field.enabled ? "字段已停用，只保留历史值" : undefined;
  if (field.kind === "dictionary") {
    const options = field.options.filter((option) => option.enabled || option.optionKey === value);
    return (
      <FormControl disabled={!field.enabled} required={field.required && field.enabled} fullWidth>
        <InputLabel>{field.name}</InputLabel>
        <Select
          aria-label={field.name}
          displayEmpty
          label={field.name}
          renderValue={(selected) => {
            const selectedValue = String(selected ?? "");
            if (!selectedValue) return <em>选择{field.name}</em>;
            return (
              options.find((option) => option.optionKey === selectedValue)?.label ?? selectedValue
            );
          }}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value || undefined)}
        >
          <MenuItem value="">
            <em>选择{field.name}</em>
          </MenuItem>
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
  return (
    <TextField
      aria-label={label}
      disabled={!field.enabled}
      fullWidth
      helperText={helper}
      inputMode={field.kind === "number" ? "decimal" : undefined}
      label={label}
      onChange={(event) => {
        const next = event.target.value;
        onChange(next || undefined);
      }}
      required={field.required && field.enabled}
      slotProps={
        field.kind === "number" ? { htmlInput: { min: 0, step: field.step ?? "any" } } : undefined
      }
      type="text"
      value={value ?? ""}
    />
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
    <FormControl component="fieldset" fullWidth>
      <Typography component="legend" sx={{ mb: 1 }} variant="subtitle2">
        记录类型
      </Typography>
      <ToggleButtonGroup
        aria-label="记录类型"
        exclusive
        fullWidth
        onChange={(_, next) => {
          if (next) onChange(next);
        }}
        sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}
        value={value}
      >
        {recordTypes.map((definition) => (
          <ToggleButton key={definition.typeKey} value={definition.typeKey}>
            <RecordTypeIcon fontSize="small" sx={{ mr: 1 }} icon={definition.icon} />
            {definition.name}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {recordTypes.length === 0 && <FormHelperText>请先在设置中创建记录类型</FormHelperText>}
    </FormControl>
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
    snapshotDefinition?.typeKey ?? record?.type ?? availableTypes[0]?.typeKey ?? "";
  const [type, setType] = useState(initialType);
  const definition = snapshotDefinition ?? typeFor(recordTypes, type);
  const [recordTime, setRecordTime] = useState(
    toLocalInput(snapshot?.recordTime ?? record?.recordTime ?? new Date().toISOString()),
  );
  const [data, setData] = useState<RecordData>(() => initialData(definition, record, snapshot));
  const [remark, setRemark] = useState(snapshot?.remark ?? record?.remark ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [flowStep, setFlowStep] = useState(flow ? flowStepFromLocation : 0);
  const editing = Boolean(record);
  const flowTypeStep = flow && !editing && flowStep === 0;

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
      window.history.pushState(
        { ...window.history.state, recordStep: "details" },
        "",
        flowStepUrl(1),
      );
    }
    setError("");
    setFlowStep(1);
  }

  function retreatFlow(): void {
    if (window.history.state?.recordFlow) window.history.back();
    else {
      window.history.replaceState(window.history.state, "", flowStepUrl(0));
      setFlowStep(0);
    }
  }

  async function save(): Promise<void> {
    if (!recordTime) {
      setError("请选择记录时间");
      return;
    }
    if (!definition) {
      setError("记录类型不存在或已被移除");
      return;
    }
    let fieldValues: RecordData;
    try {
      fieldValues = normalizeRecordData(definition, data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "数值格式无效");
      return;
    }
    setSaving(true);
    setError("");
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
    <Box
      component="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (flowTypeStep) advanceFlow();
        else void save();
      }}
    >
      <Stack spacing={3}>
        <Box>
          <Typography color="text.secondary" variant="overline">
            {flow && !editing
              ? `第 ${flowStep + 1} 步 / 2`
              : record
                ? `编辑 v${record.currentVersion}`
                : "新增记录"}
          </Typography>
          <Typography component="h2" variant="h5">
            {flow && !editing
              ? flowTypeStep
                ? "选择记录类型"
                : `填写${definition?.name ?? "记录"}详情`
              : editing
                ? `编辑${definition?.name ?? "记录"}`
                : "新增记录"}
          </Typography>
          {flow && !editing && flowTypeStep && (
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              先选择一种记录类型，再填写具体内容。
            </Typography>
          )}
        </Box>

        {!editing && flowTypeStep && (
          <RecordTypePicker recordTypes={availableTypes} value={type} onChange={changeType} />
        )}

        {!editing && !flow && (
          <FormControl fullWidth required>
            <InputLabel>记录类型</InputLabel>
            <Select
              aria-label="记录类型"
              label="记录类型"
              value={type}
              onChange={(event) => changeType(event.target.value)}
            >
              {availableTypes.map((item) => (
                <MenuItem key={item.typeKey} value={item.typeKey}>
                  {item.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}

        {!flowTypeStep && (
          <>
            <DateTimePicker
              label="记录时间"
              onChange={(value) =>
                setRecordTime(value?.isValid() ? value.format("YYYY-MM-DDTHH:mm") : "")
              }
              slotProps={{
                textField: {
                  fullWidth: true,
                  helperText: "默认当前时间，可修改为补记时间",
                  required: true,
                },
              }}
              value={recordTime ? dayjs(recordTime) : null}
            />
            {visibleFields && visibleFields.length > 0 && (
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { sm: "repeat(2, 1fr)" } }}>
                {visibleFields.map((field) => (
                  <FieldInput
                    field={field}
                    key={field.id}
                    value={data[field.fieldKey]}
                    onChange={(value) => setValue(field.fieldKey, value)}
                  />
                ))}
              </Box>
            )}
            <TextField
              fullWidth
              label="备注（可选）"
              multiline
              minRows={3}
              placeholder="补充当时的情况，方便家人理解"
              value={remark}
              onChange={(event) => setRemark(event.target.value)}
            />
          </>
        )}

        {error && (
          <Alert severity="error" role="alert">
            {error}
          </Alert>
        )}

        <Stack direction="row" spacing={2} sx={{ justifyContent: "space-between" }}>
          <Button
            startIcon={<ArrowBackIcon />}
            onClick={flow && !editing && flowStep === 1 ? retreatFlow : onCancel}
            type="button"
          >
            {flow && !editing && flowStep === 1
              ? "上一步"
              : flow && !editing
                ? "返回时间线"
                : "取消"}
          </Button>
          <Button
            disabled={saving || (flowTypeStep && !type)}
            endIcon={flowTypeStep ? <ArrowForwardIcon /> : <CheckIcon />}
            variant="contained"
            type="submit"
          >
            {flowTypeStep ? "下一步" : saving ? "保存中…" : "保存"}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
