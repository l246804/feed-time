import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import {
  Alert,
  Button,
  Checkbox,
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
import { ApiError, createRecordType, updateRecordType } from "../api";
import type { RecordFieldKind, RecordTypeDefinition, Session } from "../types/app";
import AppPage from "./AppPage";
import RecordTypeIcon, { RECORD_TYPE_ICON_OPTIONS } from "./RecordTypeIcon";

interface DraftField {
  id: string;
  name: string;
  kind: RecordFieldKind;
  required: boolean;
  unit: string;
  step: number;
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
    kind: "number",
    required: false,
    unit: "",
    step: 1,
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
    step: field.step ?? 1,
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
  onSaved,
}: {
  session: Session;
  recordType?: RecordTypeDefinition;
  onBack: () => void;
  onSaved: (recordType: RecordTypeDefinition) => void;
}) {
  const editing = recordType !== undefined;
  const [name, setName] = useState(recordType?.name ?? "");
  const [icon, setIcon] = useState(recordType?.icon ?? "favorite");
  const [fields, setFields] = useState<DraftField[]>(
    recordType ? draftFieldsFromDefinition(recordType) : [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setName(recordType?.name ?? "");
    setIcon(recordType?.icon ?? "favorite");
    setFields(recordType ? draftFieldsFromDefinition(recordType) : []);
    setError("");
  }, [recordType]);

  function updateField(id: string, patch: Partial<DraftField>): void {
    setFields((current) =>
      current.map((field) => (field.id === id ? { ...field, ...patch } : field)),
    );
  }

  function handleKindChange(id: string, event: SelectChangeEvent<RecordFieldKind>): void {
    updateField(id, { kind: event.target.value as RecordFieldKind });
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
      const emptyDictionary = fields.find(
        (field) => field.kind === "dictionary" && dictionaryOptions(field.optionsText).length === 0,
      );
      if (emptyDictionary) {
        setError(`${emptyDictionary.name}至少需要一个字典选项`);
        return;
      }
    }
    setSaving(true);
    setError("");
    try {
      const saved = editing
        ? await updateRecordType(session.householdId, recordType.id, {
            name: trimmedName,
            icon,
          })
        : await createRecordType(session.householdId, {
            name: trimmedName,
            icon,
            fields: fields.map((field) => ({
              name: field.name.trim(),
              kind: field.kind,
              required: field.required,
              ...(field.kind === "number"
                ? { unit: field.unit.trim() || undefined, step: field.step }
                : {}),
              ...(field.kind === "dictionary"
                ? { options: dictionaryOptions(field.optionsText) }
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
      className="record-type-editor-page"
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
      <div className="app-page-content type-editor-content">
        <section className="settings-card type-basics-card" aria-labelledby="type-basics-title">
          <div className="section-heading">
            <div>
              <h2 id="type-basics-title">基本信息</h2>
              <p>名称和 Material 图标会显示在新增页、时间线和详情中。</p>
            </div>
          </div>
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
                      <span>{selected?.label ?? "Material 图标"}</span>
                    </Stack>
                  );
                }}
                value={icon}
              >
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
        </section>

        <section className="settings-card" aria-labelledby="type-fields-title">
          <div className="section-heading">
            <div>
              <h2 id="type-fields-title">需要填写的数据</h2>
              <p>备注会自动加入每条记录，这里只添加额外字段。</p>
            </div>
            {!editing && (
              <Button
                aria-label="添加字段"
                onClick={() => setFields((current) => [...current, newDraftField(current.length)])}
                startIcon={<AddIcon />}
                type="button"
                variant="outlined"
              >
                添加字段
              </Button>
            )}
          </div>

          {editing ? (
            <Stack spacing={1}>
              {fields.length === 0 ? (
                <Typography color="text.secondary">当前类型只记录备注。</Typography>
              ) : (
                fields.map((field, index) => (
                  <Typography key={field.id} color="text.secondary">
                    {index + 1}. {field.name} ·{" "}
                    {fieldKindOptions.find((item) => item.value === field.kind)?.label}
                    {field.required ? " · 必填" : ""}
                  </Typography>
                ))
              )}
              <Typography color="text.secondary" variant="body2">
                字段的新增、编辑、排序和删除将在字段配置任务中完成。
              </Typography>
            </Stack>
          ) : fields.length === 0 ? (
            <div className="empty-state compact-empty-state">
              <strong>只记录备注也可以</strong>
              <span>需要数值、文本或字典时再添加字段。</span>
            </div>
          ) : (
            <Stack spacing={2}>
              {fields.map((field, index) => (
                <article className="type-field-card" key={field.id}>
                  <div className="type-field-heading">
                    <strong>字段 {index + 1}</strong>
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
                  </div>
                  <div className="form-grid">
                    <TextField
                      fullWidth
                      label={`字段名称 ${index + 1}`}
                      onChange={(event) => updateField(field.id, { name: event.target.value })}
                      placeholder="例如：剂量"
                      required
                      value={field.name}
                    />
                    <FormControl fullWidth>
                      <InputLabel id={`${field.id}-kind-label`}>字段类型 {index + 1}</InputLabel>
                      <Select
                        label={`字段类型 ${index + 1}`}
                        labelId={`${field.id}-kind-label`}
                        onChange={(event) => handleKindChange(field.id, event)}
                        value={field.kind}
                      >
                        {fieldKindOptions.map((option) => (
                          <MenuItem key={option.value} value={option.value}>
                            {option.label}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </div>

                  {field.kind === "number" && (
                    <div className="form-grid">
                      <TextField
                        fullWidth
                        label="单位（可选）"
                        onChange={(event) => updateField(field.id, { unit: event.target.value })}
                        placeholder="ml、分钟、°C"
                        value={field.unit}
                      />
                      <TextField
                        fullWidth
                        label="每次增减"
                        onChange={(event) =>
                          updateField(field.id, { step: Number(event.target.value) || 1 })
                        }
                        type="number"
                        slotProps={{ htmlInput: { min: 0.01, step: "any" } }}
                        value={field.step}
                      />
                    </div>
                  )}

                  {field.kind === "dictionary" && (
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
                </article>
              ))}
            </Stack>
          )}
        </section>

        {error && <Alert severity="error">{error}</Alert>}
      </div>
    </AppPage>
  );
}
