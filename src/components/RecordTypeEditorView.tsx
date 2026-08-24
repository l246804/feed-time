import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import CheckIcon from "@mui/icons-material/Check";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { SelectChangeEvent } from "@mui/material/Select";
import { useEffect, useState } from "react";
import {
  ApiError,
  createRecordField,
  createRecordType,
  deleteRecordField,
  moveRecordField,
  updateRecordField,
  updateRecordType,
} from "../api";
import type { RecordFieldKind, RecordTypeDefinition, Session } from "../types/app";
import AppPage from "./AppPage";
import RecordFieldEditorDialog, {
  fieldDraftPayload,
  type RecordFieldDraft,
} from "./RecordFieldEditorDialog";
import RecordTypeIcon, { RECORD_TYPE_ICON_OPTIONS } from "./RecordTypeIcon";

interface DraftField {
  id: string;
  name: string;
  kind: RecordFieldKind | "";
  required: boolean;
  unit: string;
  step: string;
  defaultValue: string;
  optionsText: string;
}

const fieldKindOptions: { label: string; value: RecordFieldKind }[] = [
  { label: "数值", value: "number" },
  { label: "文本", value: "text" },
  { label: "字典", value: "dictionary" },
];

function newDraftField(index: number): DraftField {
  return {
    id: `draft-field-${index}-${Date.now()}`,
    name: "",
    kind: "",
    required: false,
    unit: "",
    step: "",
    defaultValue: "",
    optionsText: "",
  };
}

function draftFieldsFromDefinition(recordType: RecordTypeDefinition): DraftField[] {
  return recordType.fields.map((field) => ({
    id: field.id,
    name: field.name,
    kind: field.kind,
    required: field.required,
    unit: field.unit ?? "",
    step: field.step === undefined ? "" : String(field.step),
    defaultValue:
      field.kind === "number" && field.defaultValue !== undefined ? String(field.defaultValue) : "",
    optionsText: field.options.map((option) => option.label).join("\n"),
  }));
}

function dictionaryOptions(text: string): string[] {
  return text
    .split(/[\n,，]/)
    .map((option) => option.trim())
    .filter(Boolean);
}

export default function RecordTypeEditorView({
  session,
  recordType,
  onBack,
  onRecordTypeChange,
  onSaved,
}: {
  session: Session;
  recordType?: RecordTypeDefinition;
  onBack: () => void;
  onRecordTypeChange?: (recordType: RecordTypeDefinition) => void;
  onSaved: (recordType: RecordTypeDefinition) => void;
}) {
  const [currentRecordType, setCurrentRecordType] = useState(recordType);
  const editing = currentRecordType !== undefined;
  const [name, setName] = useState(recordType?.name ?? "");
  const [icon, setIcon] = useState(recordType?.icon ?? "");
  const [fields, setFields] = useState<DraftField[]>(
    recordType ? draftFieldsFromDefinition(recordType) : [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldDialog, setFieldDialog] = useState<{
    field?: RecordTypeDefinition["fields"][number];
  } | null>(null);
  const [pendingFieldDelete, setPendingFieldDelete] = useState<
    RecordTypeDefinition["fields"][number] | null
  >(null);

  useEffect(() => {
    setCurrentRecordType(recordType);
    setName(recordType?.name ?? "");
    setIcon(recordType?.icon ?? "");
    setFields(recordType ? draftFieldsFromDefinition(recordType) : []);
    setError("");
  }, [recordType]);

  function updateField(id: string, patch: Partial<DraftField>): void {
    setFields((current) =>
      current.map((field) => (field.id === id ? { ...field, ...patch } : field)),
    );
  }

  function handleKindChange(id: string, event: SelectChangeEvent<RecordFieldKind | "">): void {
    const kind = event.target.value as RecordFieldKind | "";
    updateField(id, { kind, defaultValue: "", optionsText: "" });
  }

  async function saveFieldDraft(draft: RecordFieldDraft): Promise<void> {
    if (!currentRecordType) return;
    const payload = fieldDraftPayload(
      draft,
      fieldDialog?.field?.kind === "dictionary" && draft.kind === "dictionary",
    );
    const updated = fieldDialog?.field
      ? await updateRecordField(session.householdId, fieldDialog.field.id, payload)
      : await createRecordField(session.householdId, {
          recordTypeId: currentRecordType.id,
          ...payload,
          name: payload.name,
          kind: payload.kind,
        });
    setCurrentRecordType(updated);
    onRecordTypeChange?.(updated);
    setFieldDialog(null);
  }

  async function moveExistingField(
    field: RecordTypeDefinition["fields"][number],
    direction: "up" | "down",
  ): Promise<void> {
    if (!currentRecordType) return;
    setSaving(true);
    setError("");
    try {
      const updated = await moveRecordField(session.householdId, field.id, direction);
      setCurrentRecordType(updated);
      onRecordTypeChange?.(updated);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "字段移动失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteExistingField(): Promise<void> {
    if (!currentRecordType || !pendingFieldDelete) return;
    setSaving(true);
    setError("");
    try {
      const updated = await deleteRecordField(session.householdId, pendingFieldDelete.id);
      setCurrentRecordType(updated);
      onRecordTypeChange?.(updated);
      setPendingFieldDelete(null);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "字段删除失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  async function save(): Promise<void> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("请填写类型名称");
      return;
    }
    if (!editing) {
      const emptyField = fields.find((field) => !field.name.trim());
      if (emptyField) {
        setError("请填写每个字段的名称");
        return;
      }
      const emptyKind = fields.find((field) => !field.kind);
      if (emptyKind) {
        setError(`${emptyKind.name || "字段"}请选择字段类型`);
        return;
      }
      const emptyDictionary = fields.find(
        (field) => field.kind === "dictionary" && dictionaryOptions(field.optionsText).length === 0,
      );
      if (emptyDictionary) {
        setError(`${emptyDictionary.name}至少需要一个字典选项`);
        return;
      }
      const invalidNumber = fields.find(
        (field) =>
          field.kind === "number" &&
          ((field.step.trim() !== "" &&
            (Number(field.step) <= 0 || !Number.isFinite(Number(field.step)))) ||
            (field.defaultValue.trim() !== "" &&
              (!Number.isFinite(Number(field.defaultValue)) || Number(field.defaultValue) < 0))),
      );
      if (invalidNumber) {
        setError(`${invalidNumber.name || "数值字段"}的步进或默认值无效`);
        return;
      }
      const invalidDictionaryDefault = fields.find(
        (field) =>
          field.kind === "dictionary" &&
          field.defaultValue.trim() !== "" &&
          !dictionaryOptions(field.optionsText).includes(field.defaultValue.trim()),
      );
      if (invalidDictionaryDefault) {
        setError(`${invalidDictionaryDefault.name}的默认选项无效`);
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      const saved = editing
        ? await updateRecordType(session.householdId, currentRecordType?.id ?? "", {
            name: trimmedName,
            ...(icon ? { icon } : {}),
          })
        : await createRecordType(session.householdId, {
            name: trimmedName,
            ...(icon ? { icon } : {}),
            fields: fields.map((field) => ({
              name: field.name.trim(),
              kind: field.kind as RecordFieldKind,
              required: field.required,
              ...(field.kind === "number"
                ? {
                    unit: field.unit.trim() || undefined,
                    ...(field.step.trim() === "" ? {} : { step: Number(field.step) }),
                    ...(field.defaultValue.trim() === ""
                      ? {}
                      : { defaultValue: Number(field.defaultValue) }),
                  }
                : {}),
              ...(field.kind === "dictionary"
                ? {
                    options: dictionaryOptions(field.optionsText).map((label) => ({
                      label,
                      ...(label === field.defaultValue.trim() ? { isDefault: true } : {}),
                    })),
                  }
                : {}),
            })),
          });
      onSaved(saved);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "记录类型保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  const title = editing ? "编辑记录类型" : "新增记录类型";

  return (
    <AppPage
      backLabel="设置"
      eyebrow="家庭记录配置"
      footer={
        <Stack sx={{ display: "flex", flexDirection: "row", gap: 1, justifyContent: "flex-end" }}>
          <Button onClick={onBack} type="button" variant="outlined">
            取消
          </Button>
          <Button
            aria-label={editing ? "保存记录类型" : "保存类型"}
            disabled={saving}
            onClick={() => void save()}
            startIcon={<CheckIcon />}
            type="button"
            variant="contained"
          >
            {saving ? "保存中…" : editing ? "保存修改" : "保存类型"}
          </Button>
        </Stack>
      }
      onBack={onBack}
      title={title}
    >
      <Stack spacing={3}>
        <Card component="section" aria-labelledby="type-basics-title">
          <CardContent>
            <Stack spacing={1} sx={{ mb: 2 }}>
              <Typography component="h2" id="type-basics-title" variant="h6">
                基本信息
              </Typography>
              <Typography color="text.secondary">
                名称和 Material 图标会显示在新增页、时间线和详情中。
              </Typography>
            </Stack>
            <Stack spacing={2}>
              <TextField
                autoFocus
                fullWidth
                label="类型名称"
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：用药、睡眠、辅食"
                required
                slotProps={{ htmlInput: { maxLength: 40 } }}
                value={name}
              />
              <FormControl fullWidth>
                <InputLabel id="record-type-icon-label">Material 图标</InputLabel>
                <Select
                  label="Material 图标"
                  labelId="record-type-icon-label"
                  onChange={(event) => setIcon(event.target.value)}
                  renderValue={(value) => {
                    const selected = RECORD_TYPE_ICON_OPTIONS.find(
                      (option) => option.value === value,
                    );
                    return (
                      <Stack
                        sx={{ alignItems: "center", display: "flex", flexDirection: "row", gap: 1 }}
                      >
                        <RecordTypeIcon icon={String(value)} fontSize="small" />
                        <span>{selected?.label ?? "使用服务端默认图标"}</span>
                      </Stack>
                    );
                  }}
                  value={icon}
                >
                  {!editing && <MenuItem value="">使用服务端默认图标</MenuItem>}
                  {RECORD_TYPE_ICON_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      <Stack
                        sx={{ alignItems: "center", display: "flex", flexDirection: "row", gap: 1 }}
                      >
                        <RecordTypeIcon icon={option.value} fontSize="small" />
                        <span>{option.label}</span>
                      </Stack>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
          </CardContent>
        </Card>

        <Card component="section" aria-labelledby="type-fields-title">
          <CardContent>
            <Stack
              direction="row"
              sx={{ alignItems: "center", justifyContent: "space-between", mb: 2 }}
            >
              <Box>
                <Typography component="h2" id="type-fields-title" variant="h6">
                  需要填写的数据
                </Typography>
                <Typography color="text.secondary">
                  备注会自动加入每条记录，这里只添加额外字段。
                </Typography>
              </Box>
              <Button
                aria-label="添加字段"
                onClick={() =>
                  editing
                    ? setFieldDialog({})
                    : setFields((current) => [...current, newDraftField(current.length)])
                }
                startIcon={<AddIcon />}
                type="button"
                variant="outlined"
              >
                添加字段
              </Button>
            </Stack>

            {editing ? (
              <Stack spacing={1}>
                {currentRecordType?.fields.length === 0 ? (
                  <Typography color="text.secondary">当前类型只记录备注。</Typography>
                ) : (
                  currentRecordType?.fields.map((field, index) => (
                    <Stack
                      direction="row"
                      key={field.id}
                      spacing={1}
                      sx={{ alignItems: "center", justifyContent: "space-between" }}
                    >
                      <Typography color="text.secondary">
                        {index + 1}. {field.name} ·{" "}
                        {fieldKindOptions.find((item) => item.value === field.kind)?.label}
                        {field.required ? " · 必填" : ""}
                        {field.kind === "number" && field.defaultValue !== undefined
                          ? ` · 默认 ${field.defaultValue}`
                          : ""}
                      </Typography>
                      <Stack direction="row" spacing={0.25}>
                        <Button
                          aria-label={`编辑字段${field.name}`}
                          onClick={() => setFieldDialog({ field })}
                          size="small"
                        >
                          编辑
                        </Button>
                        <Button
                          aria-label={`上移字段${field.name}`}
                          disabled={index === 0 || saving}
                          onClick={() => void moveExistingField(field, "up")}
                          size="small"
                          startIcon={<ArrowUpwardIcon />}
                        >
                          上移
                        </Button>
                        <Button
                          aria-label={`下移字段${field.name}`}
                          disabled={index === (currentRecordType?.fields.length ?? 0) - 1 || saving}
                          onClick={() => void moveExistingField(field, "down")}
                          size="small"
                          startIcon={<ArrowDownwardIcon />}
                        >
                          下移
                        </Button>
                        <Button
                          aria-label={`删除字段${field.name}`}
                          color="error"
                          disabled={saving}
                          onClick={() => setPendingFieldDelete(field)}
                          size="small"
                        >
                          删除
                        </Button>
                      </Stack>
                    </Stack>
                  ))
                )}
              </Stack>
            ) : fields.length === 0 ? (
              <Stack spacing={1} sx={{ py: 2 }}>
                <Typography sx={{ fontWeight: 600 }}>只记录备注也可以</Typography>
                <Typography color="text.secondary">需要数值、文本或字典时再添加字段。</Typography>
              </Stack>
            ) : (
              <Stack spacing={2}>
                {fields.map((field, index) => (
                  <Card key={field.id} variant="outlined">
                    <CardContent>
                      <Stack
                        direction="row"
                        sx={{ alignItems: "center", justifyContent: "space-between" }}
                      >
                        <Typography sx={{ fontWeight: 600 }}>字段 {index + 1}</Typography>
                        <Stack direction="row" spacing={0.25}>
                          <Button
                            aria-label={`上移字段 ${index + 1}`}
                            disabled={index === 0}
                            onClick={() =>
                              setFields((current) => {
                                const next = [...current];
                                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                                return next;
                              })
                            }
                            size="small"
                            startIcon={<ArrowUpwardIcon />}
                            type="button"
                          >
                            上移
                          </Button>
                          <Button
                            aria-label={`下移字段 ${index + 1}`}
                            disabled={index === fields.length - 1}
                            onClick={() =>
                              setFields((current) => {
                                const next = [...current];
                                [next[index], next[index + 1]] = [next[index + 1], next[index]];
                                return next;
                              })
                            }
                            size="small"
                            startIcon={<ArrowDownwardIcon />}
                            type="button"
                          >
                            下移
                          </Button>
                          <Button
                            aria-label={`移除字段 ${index + 1}`}
                            color="error"
                            onClick={() =>
                              setFields((current) => current.filter((item) => item.id !== field.id))
                            }
                            size="small"
                            startIcon={<DeleteOutlineIcon />}
                            type="button"
                          >
                            移除
                          </Button>
                        </Stack>
                      </Stack>
                      <Box
                        sx={{
                          display: "grid",
                          gap: 2,
                          gridTemplateColumns: { sm: "repeat(2, 1fr)" },
                          mt: 2,
                        }}
                      >
                        <TextField
                          fullWidth
                          label={`字段名称 ${index + 1}`}
                          onChange={(event) => updateField(field.id, { name: event.target.value })}
                          placeholder="例如：剂量"
                          required
                          value={field.name}
                        />
                        <FormControl fullWidth>
                          <InputLabel id={`${field.id}-kind-label`}>
                            字段类型 {index + 1}
                          </InputLabel>
                          <Select
                            label={`字段类型 ${index + 1}`}
                            labelId={`${field.id}-kind-label`}
                            onChange={(event) => handleKindChange(field.id, event)}
                            value={field.kind}
                          >
                            <MenuItem value="">请选择字段类型</MenuItem>
                            {fieldKindOptions.map((option) => (
                              <MenuItem key={option.value} value={option.value}>
                                {option.label}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Box>

                      {field.kind === "number" && (
                        <Box
                          sx={{
                            display: "grid",
                            gap: 2,
                            gridTemplateColumns: { sm: "repeat(2, 1fr)" },
                          }}
                        >
                          <TextField
                            fullWidth
                            label="单位（可选）"
                            onChange={(event) =>
                              updateField(field.id, { unit: event.target.value })
                            }
                            placeholder="ml、分钟、°C"
                            value={field.unit}
                          />
                          <TextField
                            fullWidth
                            label="每次增减"
                            onChange={(event) =>
                              updateField(field.id, { step: event.target.value })
                            }
                            type="number"
                            slotProps={{ htmlInput: { min: 0.01, step: "any" } }}
                            value={field.step}
                          />
                        </Box>
                      )}

                      {field.kind === "number" && (
                        <TextField
                          fullWidth
                          label="默认值（可选）"
                          onChange={(event) =>
                            updateField(field.id, { defaultValue: event.target.value })
                          }
                          type="number"
                          value={field.defaultValue}
                        />
                      )}

                      {field.kind === "dictionary" && (
                        <Stack spacing={1}>
                          <TextField
                            fullWidth
                            label={`字典选项 ${index + 1}`}
                            minRows={3}
                            multiline
                            onChange={(event) =>
                              updateField(field.id, { optionsText: event.target.value })
                            }
                            placeholder="每行一个选项，例如：\n口服\n外用"
                            value={field.optionsText}
                          />
                          <TextField
                            fullWidth
                            label="默认选项（可选）"
                            onChange={(event) =>
                              updateField(field.id, { defaultValue: event.target.value })
                            }
                            select
                            value={field.defaultValue}
                          >
                            <MenuItem value="">无默认值</MenuItem>
                            {dictionaryOptions(field.optionsText).map((option) => (
                              <MenuItem key={option} value={option}>
                                {option}
                              </MenuItem>
                            ))}
                          </TextField>
                        </Stack>
                      )}

                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={field.required}
                            onChange={(event) =>
                              updateField(field.id, { required: event.target.checked })
                            }
                          />
                        }
                        label="此字段必填"
                      />
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>

        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
      <RecordFieldEditorDialog
        field={fieldDialog?.field}
        onClose={() => setFieldDialog(null)}
        onSubmit={saveFieldDraft}
        open={fieldDialog !== null}
      />
      <Dialog
        onClose={() => {
          if (!saving) setPendingFieldDelete(null);
        }}
        open={pendingFieldDelete !== null}
      >
        <DialogTitle>删除字段{pendingFieldDelete?.name ?? ""}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            删除后不能恢复，已经保存的记录仍保留自己的类型快照。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button disabled={saving} onClick={() => setPendingFieldDelete(null)}>
            取消
          </Button>
          <Button
            color="error"
            disabled={saving}
            onClick={() => void confirmDeleteExistingField()}
            variant="contained"
          >
            确认删除字段
          </Button>
        </DialogActions>
      </Dialog>
    </AppPage>
  );
}
