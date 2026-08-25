import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import CheckIcon from "@mui/icons-material/Check";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import {
  ApiError,
  createRecordField,
  deleteRecordField,
  moveRecordField,
  updateRecordField,
  updateRecordType,
} from "../api";
import type { RecordTypeDefinition, Session } from "../types/app";
import AppPage from "./AppPage";
import { useAppFeedback } from "./AppFeedback";
import RecordFieldEditorDialog, {
  fieldDraftPayload,
  type RecordFieldDraft,
} from "./RecordFieldEditorDialog";
import RecordTypeIcon, { RECORD_TYPE_ICON_OPTIONS } from "./RecordTypeIcon";

const fieldKindLabels = {
  dictionary: "字典",
  number: "数值",
  text: "文本",
} as const;

export default function RecordTypeEditorView({
  session,
  recordType,
  onBack,
  onRecordTypeChange,
  onSaved,
}: {
  session: Session;
  recordType: RecordTypeDefinition;
  onBack: () => void;
  onRecordTypeChange?: (recordType: RecordTypeDefinition) => void;
  onSaved: (recordType: RecordTypeDefinition) => void;
}) {
  const { showSnackbar } = useAppFeedback();
  const [currentRecordType, setCurrentRecordType] = useState(recordType);
  const [name, setName] = useState(recordType.name);
  const [icon, setIcon] = useState(recordType.icon);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState(false);
  const [fieldDialog, setFieldDialog] = useState<{
    field?: RecordTypeDefinition["fields"][number];
  } | null>(null);
  const [pendingFieldDelete, setPendingFieldDelete] = useState<
    RecordTypeDefinition["fields"][number] | null
  >(null);

  useEffect(() => {
    setCurrentRecordType(recordType);
    setName(recordType.name);
    setIcon(recordType.icon);
    setError("");
    setNameError(false);
  }, [recordType]);

  function setUpdatedRecordType(updated: RecordTypeDefinition): void {
    setCurrentRecordType(updated);
    onRecordTypeChange?.(updated);
  }

  async function saveFieldDraft(draft: RecordFieldDraft): Promise<void> {
    const payload = fieldDraftPayload(
      draft,
      fieldDialog?.field?.kind === "dictionary" && draft.kind === "dictionary",
    );
    const updated = fieldDialog?.field
      ? await updateRecordField(session.householdId, fieldDialog.field.id, payload)
      : await createRecordField(session.householdId, {
          recordTypeId: currentRecordType.id,
          ...payload,
        });
    setUpdatedRecordType(updated);
    setFieldDialog(null);
  }

  async function moveField(
    field: RecordTypeDefinition["fields"][number],
    direction: "up" | "down",
  ): Promise<void> {
    setSaving(true);
    setError("");
    try {
      setUpdatedRecordType(await moveRecordField(session.householdId, field.id, direction));
    } catch (cause) {
      showSnackbar(cause instanceof ApiError ? cause.message : "字段移动失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteField(): Promise<void> {
    if (!pendingFieldDelete) return;
    setSaving(true);
    setError("");
    try {
      setUpdatedRecordType(await deleteRecordField(session.householdId, pendingFieldDelete.id));
      setPendingFieldDelete(null);
    } catch (cause) {
      showSnackbar(cause instanceof ApiError ? cause.message : "字段删除失败，请稍后重试", "error");
    } finally {
      setSaving(false);
    }
  }

  async function save(): Promise<void> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("请填写类型名称");
      setNameError(true);
      return;
    }
    setSaving(true);
    setError("");
    setNameError(false);
    try {
      onSaved(
        await updateRecordType(session.householdId, currentRecordType.id, {
          name: trimmedName,
          icon,
        }),
      );
    } catch (cause) {
      showSnackbar(
        cause instanceof ApiError ? cause.message : "记录类型保存失败，请稍后重试",
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppPage
      backLabel="设置"
      eyebrow="家庭记录配置"
      footer={
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button onClick={onBack} type="button" variant="outlined">
            取消
          </Button>
          <Button
            aria-label="保存记录类型"
            disabled={saving}
            onClick={() => void save()}
            startIcon={<CheckIcon />}
            type="button"
            variant="contained"
          >
            {saving ? "保存中…" : "保存修改"}
          </Button>
        </Stack>
      }
      onBack={onBack}
      title="编辑记录类型"
    >
      <Stack spacing={3}>
        <Card component="section" aria-labelledby="type-basics-title">
          <CardContent>
            <Typography component="h2" id="type-basics-title" sx={{ mb: 2 }} variant="h6">
              基本信息
            </Typography>
            <Stack spacing={2}>
              <TextField
                autoFocus
                error={nameError}
                fullWidth
                helperText={nameError ? error : undefined}
                label="类型名称"
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                  setNameError(false);
                }}
                required
                slotProps={{ htmlInput: { maxLength: 40 } }}
                value={name}
              />
              <FormControl fullWidth>
                <InputLabel id="record-type-icon-label">图标</InputLabel>
                <Select
                  label="图标"
                  labelId="record-type-icon-label"
                  onChange={(event) => setIcon(event.target.value)}
                  renderValue={(value) => {
                    const selected = RECORD_TYPE_ICON_OPTIONS.find(
                      (option) => option.value === value,
                    );
                    return (
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <RecordTypeIcon icon={String(value)} fontSize="small" />
                        <span>{selected?.label ?? "默认图标"}</span>
                      </Stack>
                    );
                  }}
                  value={icon}
                >
                  {RECORD_TYPE_ICON_OPTIONS.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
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
              direction={{ sm: "row", xs: "column" }}
              spacing={1}
              sx={{ alignItems: { sm: "center", xs: "stretch" }, mb: 2 }}
            >
              <Typography component="h2" id="type-fields-title" sx={{ flex: 1 }} variant="h6">
                字段配置
              </Typography>
              <Button
                aria-label="添加字段"
                onClick={() => setFieldDialog({})}
                startIcon={<AddIcon />}
                type="button"
                variant="outlined"
              >
                添加字段
              </Button>
            </Stack>

            {currentRecordType.fields.length === 0 ? (
              <Typography color="text.secondary">暂无字段配置</Typography>
            ) : (
              <Stack spacing={1}>
                {currentRecordType.fields.map((field, index) => (
                  <Stack
                    direction={{ sm: "row", xs: "column" }}
                    key={field.id}
                    spacing={1}
                    sx={{ alignItems: { sm: "center", xs: "stretch" } }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="subtitle1">
                        {index + 1}. {field.name}
                      </Typography>
                      <Stack
                        direction="row"
                        spacing={0.75}
                        useFlexGap
                        sx={{ flexWrap: "wrap", mt: 0.5 }}
                      >
                        <Chip
                          color="primary"
                          label={fieldKindLabels[field.kind]}
                          size="small"
                          variant="outlined"
                        />
                        {field.unit && (
                          <Chip label={`单位 ${field.unit}`} size="small" variant="outlined" />
                        )}
                        {field.required && (
                          <Chip color="error" label="必填" size="small" variant="outlined" />
                        )}
                        {field.kind === "number" && field.defaultValue !== undefined && (
                          <Chip
                            label={`默认 ${field.defaultValue}`}
                            size="small"
                            variant="outlined"
                          />
                        )}
                      </Stack>
                    </Box>
                    <Stack direction="row" spacing={0.25} sx={{ flexWrap: "wrap" }}>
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
                        onClick={() => void moveField(field, "up")}
                        size="small"
                        startIcon={<ArrowUpwardIcon />}
                      >
                        上移
                      </Button>
                      <Button
                        aria-label={`下移字段${field.name}`}
                        disabled={index === currentRecordType.fields.length - 1 || saving}
                        onClick={() => void moveField(field, "down")}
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
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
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
            onClick={() => void deleteField()}
            variant="contained"
          >
            确认删除字段
          </Button>
        </DialogActions>
      </Dialog>
    </AppPage>
  );
}
