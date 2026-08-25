import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import type { RecordFieldDefinition, RecordFieldKind } from "../types/app";
import { useAppFeedback } from "./AppFeedback";
import NumberField from "./NumberField";

export interface RecordFieldDraft {
  name: string;
  kind: RecordFieldKind | "";
  required: boolean;
  unit: string;
  step: string;
  defaultValue: string;
  optionsText: string;
}

export function draftFromField(field?: RecordFieldDefinition): RecordFieldDraft {
  return {
    name: field?.name ?? "",
    kind: field?.kind ?? "number",
    required: field?.required ?? true,
    unit: field?.unit ?? "",
    step: field?.step === undefined ? "" : String(field.step),
    defaultValue:
      field?.kind === "number" && field.defaultValue !== undefined
        ? String(field.defaultValue)
        : "",
    optionsText: field?.options.map((option) => option.label).join("\n") ?? "",
  };
}

export function optionLabels(text: string): string[] {
  return text
    .split(/[\n,，]/)
    .map((option) => option.trim())
    .filter(Boolean);
}

export function fieldDraftPayload(
  draft: RecordFieldDraft,
  preserveDictionaryOptions = false,
): {
  name: string;
  kind: RecordFieldKind;
  required: boolean;
  unit?: string;
  step?: number;
  defaultValue?: number;
  options?: Array<{ label: string; isDefault?: boolean }>;
} {
  if (!draft.kind) throw new Error("字段类型不能为空");
  const options = optionLabels(draft.optionsText);
  const step = draft.step.trim() === "" ? undefined : Number(draft.step);
  return {
    name: draft.name.trim(),
    kind: draft.kind,
    required: draft.required,
    ...(draft.kind === "number"
      ? {
          unit: draft.unit.trim() || undefined,
          ...(step === undefined ? {} : { step }),
          ...(draft.defaultValue.trim() === "" ? {} : { defaultValue: Number(draft.defaultValue) }),
        }
      : draft.kind === "text"
        ? {}
        : preserveDictionaryOptions
          ? {}
          : {
              options: options.map((label) => ({
                label,
                ...(label === draft.defaultValue.trim() ? { isDefault: true } : {}),
              })),
            }),
  };
}

const fieldKindOptions: Array<{ label: string; value: RecordFieldKind }> = [
  { label: "数值", value: "number" },
  { label: "文本", value: "text" },
  { label: "字典", value: "dictionary" },
];

export default function RecordFieldEditorDialog({
  open,
  field,
  onClose,
  onSubmit,
}: {
  open: boolean;
  field?: RecordFieldDefinition;
  onClose: () => void;
  onSubmit: (draft: RecordFieldDraft) => Promise<void>;
}) {
  const { showSnackbar } = useAppFeedback();
  const [draft, setDraft] = useState<RecordFieldDraft>(() => draftFromField(field));
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<
    "name" | "kind" | "step" | "defaultValue" | "options" | null
  >(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(draftFromField(field));
    setError("");
    setFieldError(null);
  }, [field, open]);

  const options = useMemo(() => optionLabels(draft.optionsText), [draft.optionsText]);

  function update(patch: Partial<RecordFieldDraft>): void {
    setDraft((current) => ({ ...current, ...patch }));
    setError("");
    setFieldError(null);
  }

  function showError(message: string, field?: typeof fieldError): void {
    setError(message);
    setFieldError(field ?? null);
  }

  async function save(): Promise<void> {
    if (!draft.name.trim()) {
      showError("请填写字段名称", "name");
      return;
    }
    if (!draft.kind) {
      showError("字段类型不能为空", "kind");
      return;
    }
    const step = draft.step.trim() === "" ? undefined : Number(draft.step);
    if (draft.kind === "number" && step !== undefined && (!Number.isFinite(step) || step <= 0)) {
      showError("数值步进必须大于 0", "step");
      return;
    }
    if (draft.kind === "number" && draft.defaultValue.trim() !== "") {
      const defaultValue = Number(draft.defaultValue);
      if (!Number.isFinite(defaultValue) || defaultValue < 0) {
        showError("数值默认值必须是大于等于 0 的数字", "defaultValue");
        return;
      }
      if (
        step !== undefined &&
        Math.abs(defaultValue / step - Math.round(defaultValue / step)) > 1e-9
      ) {
        showError(`默认值必须按 ${step} 步进填写`, "defaultValue");
        return;
      }
    }
    if (draft.kind === "dictionary" && options.length === 0) {
      showError("字典字段至少需要一个选项", "options");
      return;
    }
    if (
      draft.kind === "dictionary" &&
      field?.kind !== "dictionary" &&
      draft.defaultValue.trim() !== ""
    ) {
      if (!options.includes(draft.defaultValue.trim())) {
        showError("默认选项必须填写已有的字典选项名称", "defaultValue");
        return;
      }
    }
    setSaving(true);
    setError("");
    setFieldError(null);
    try {
      await onSubmit(draft);
    } catch (cause) {
      showSnackbar(cause instanceof Error ? cause.message : "字段保存失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog fullWidth maxWidth="sm" onClose={saving ? undefined : onClose} open={open}>
      <DialogTitle>{field ? "编辑字段" : "新增字段"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            autoFocus
            error={fieldError === "name"}
            fullWidth
            helperText={fieldError === "name" ? error : undefined}
            label="字段名称"
            onChange={(event) => update({ name: event.target.value })}
            required
            value={draft.name}
          />
          <FormControl error={fieldError === "kind"} fullWidth required>
            <InputLabel id="record-field-kind-dialog-label">字段类型</InputLabel>
            <Select
              label="字段类型"
              labelId="record-field-kind-dialog-label"
              onChange={(event) => {
                const kind = event.target.value as RecordFieldKind;
                update({
                  kind,
                  defaultValue: "",
                  optionsText: kind === "dictionary" ? draft.optionsText : "",
                });
              }}
              value={draft.kind}
            >
              {fieldKindOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
            {fieldError === "kind" && <FormHelperText>{error}</FormHelperText>}
          </FormControl>
          {draft.kind === "number" && (
            <Stack
              direction={{ sm: "row", xs: "column" }}
              spacing={2}
              sx={{ "& > *": { flex: 1, minWidth: 0 } }}
            >
              <TextField
                fullWidth
                label="单位"
                onChange={(event) => update({ unit: event.target.value })}
                value={draft.unit}
              />
              <NumberField
                error={fieldError === "step"}
                fullWidth
                helperText={fieldError === "step" ? error : undefined}
                label="步进"
                min={0.01}
                onChange={(value) => update({ step: value })}
                step="any"
                value={draft.step}
              />
            </Stack>
          )}
          {draft.kind === "dictionary" && (
            <TextField
              disabled={field?.kind === "dictionary"}
              error={fieldError === "options"}
              fullWidth
              helperText={
                fieldError === "options"
                  ? error
                  : field?.kind === "dictionary"
                    ? "已有字典选项请在记录配置中单独维护"
                    : "每行一个选项"
              }
              label="字典选项"
              minRows={3}
              multiline
              onChange={(event) => update({ optionsText: event.target.value })}
              required
              value={draft.optionsText}
            />
          )}
          {draft.kind === "dictionary" && field?.kind !== "dictionary" && options.length > 0 ? (
            <TextField
              error={fieldError === "defaultValue"}
              fullWidth
              helperText={fieldError === "defaultValue" ? error : undefined}
              label="默认选项"
              onChange={(event) => update({ defaultValue: event.target.value })}
              select
              value={draft.defaultValue}
            >
              <MenuItem value="">无默认值</MenuItem>
              {options.map((option) => (
                <MenuItem key={option} value={option}>
                  {option}
                </MenuItem>
              ))}
            </TextField>
          ) : draft.kind === "number" ? (
            <NumberField
              error={fieldError === "defaultValue"}
              fullWidth
              helperText={fieldError === "defaultValue" ? error : undefined}
              label="默认值"
              min={0}
              onChange={(value) => update({ defaultValue: value })}
              step="any"
              value={draft.defaultValue}
            />
          ) : null}
          <FormControlLabel
            control={
              <Checkbox
                checked={draft.required}
                onChange={(event) => update({ required: event.target.checked })}
              />
            }
            label="此字段必填"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={saving} onClick={onClose}>
          取消
        </Button>
        <Button disabled={saving} onClick={() => void save()} variant="contained">
          {saving ? "保存中…" : "保存字段"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
