import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditIcon from "@mui/icons-material/Edit";
import SaveIcon from "@mui/icons-material/Save";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import ViewModuleIcon from "@mui/icons-material/ViewModule";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import {
  ApiError,
  createRecordField,
  createRecordFieldOption,
  deleteRecordField,
  deleteRecordFieldOption,
  deleteRecordType,
  moveRecordField,
  moveRecordFieldOption,
  moveRecordType,
  updateConfig,
  updateRecordField,
  updateRecordFieldOption,
  updateRecordType,
} from "../api";
import RecordTypeIcon from "./RecordTypeIcon";
import RecordFieldEditorDialog, {
  fieldDraftPayload,
  type RecordFieldDraft,
} from "./RecordFieldEditorDialog";
import RecordFieldOptionEditorDialog from "./RecordFieldOptionEditorDialog";
import type {
  HouseholdConfig,
  RecordFieldDefinition,
  RecordTypeDefinition,
  Session,
} from "../types/app";

function fieldKindLabel(field: RecordFieldDefinition): string {
  return field.kind === "number" ? "数值" : field.kind === "text" ? "文本" : "字典";
}

function fieldDescription(field: RecordFieldDefinition): string {
  return [field.name, fieldKindLabel(field), field.unit, field.required ? "必填" : undefined]
    .filter(Boolean)
    .join(" · ");
}

function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "确认删除",
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog onClose={onClose} open={open}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{body}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>取消</Button>
        <Button color="error" onClick={onConfirm} variant="contained">
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function SettingsView({
  session,
  config,
  recordTypes,
  onConfigChange,
  onRecordTypesChange,
  onAddRecordType,
  onEditRecordType,
}: {
  session: Session;
  config: HouseholdConfig;
  recordTypes: RecordTypeDefinition[];
  onConfigChange: (config: HouseholdConfig) => void;
  onRecordTypesChange: (
    update: (recordTypes: RecordTypeDefinition[]) => RecordTypeDefinition[],
  ) => void;
  onAddRecordType: () => void;
  onEditRecordType?: (recordType: RecordTypeDefinition) => void;
}) {
  const [groupWindowMinutes, setGroupWindowMinutes] = useState(config.groupWindowMinutes);
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pendingDelete, setPendingDelete] = useState<RecordTypeDefinition | null>(null);
  const [fieldEditor, setFieldEditor] = useState<{
    recordType: RecordTypeDefinition;
    field?: RecordFieldDefinition;
  } | null>(null);
  const [optionEditor, setOptionEditor] = useState<{
    recordType: RecordTypeDefinition;
    field: RecordFieldDefinition;
    option?: RecordFieldDefinition["options"][number];
  } | null>(null);
  const [pendingDeleteField, setPendingDeleteField] = useState<{
    recordType: RecordTypeDefinition;
    field: RecordFieldDefinition;
  } | null>(null);
  const [pendingDeleteOption, setPendingDeleteOption] = useState<{
    recordType: RecordTypeDefinition;
    field: RecordFieldDefinition;
    option: RecordFieldDefinition["options"][number];
  } | null>(null);

  useEffect(() => setGroupWindowMinutes(config.groupWindowMinutes), [config.groupWindowMinutes]);
  function setSaving(id: string, saving: boolean): void {
    setSavingIds((current) => {
      const next = new Set(current);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  function showError(cause: unknown): void {
    setMessage("");
    setError(cause instanceof ApiError ? cause.message : "保存失败，请稍后重试");
  }
  function replaceRecordType(updated: RecordTypeDefinition): void {
    onRecordTypesChange((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
  }
  function replaceFieldState(
    updated: RecordTypeDefinition,
    fieldId: string,
    patch: Partial<RecordFieldDefinition>,
  ): void {
    onRecordTypesChange((current) =>
      current.map((item) => {
        if (item.id !== updated.id) return item;
        const responseField = updated.fields.find((field) => field.id === fieldId);
        return {
          ...item,
          ...(responseField
            ? {
                fields: item.fields.map((field) =>
                  field.id === fieldId ? { ...field, ...patch } : field,
                ),
              }
            : {}),
        };
      }),
    );
  }
  function replaceOptionState(updated: RecordTypeDefinition, optionId: string): void {
    onRecordTypesChange((current) =>
      current.map((item) => {
        if (item.id !== updated.id) return item;
        const responseField = updated.fields.find((field) =>
          field.options.some((option) => option.id === optionId),
        );
        const responseOption = responseField?.options.find((option) => option.id === optionId);
        if (!responseField || !responseOption) return item;
        return {
          ...item,
          fields: item.fields.map((field) =>
            field.id === responseField.id
              ? {
                  ...field,
                  options: field.options.map((option) =>
                    option.id === optionId ? responseOption : option,
                  ),
                }
              : field,
          ),
        };
      }),
    );
  }

  async function saveTimelineRule(): Promise<void> {
    setSaving("config", true);
    setError("");
    try {
      onConfigChange(await updateConfig(session.householdId, { groupWindowMinutes }));
      setMessage("记录规则已保存");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving("config", false);
    }
  }
  async function toggleType(item: RecordTypeDefinition): Promise<void> {
    setSaving(item.id, true);
    setError("");
    try {
      const updated = await updateRecordType(session.householdId, item.id, {
        enabled: !item.enabled,
      });
      replaceRecordType(updated);
      setMessage(`${updated.name}已${updated.enabled ? "启用" : "停用"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(item.id, false);
    }
  }
  async function moveType(item: RecordTypeDefinition, direction: "up" | "down"): Promise<void> {
    setSaving(item.id, true);
    setError("");
    try {
      const next = await moveRecordType(session.householdId, item.id, direction);
      onRecordTypesChange(() => next);
      setMessage(`${item.name}已${direction === "up" ? "上移" : "下移"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(item.id, false);
    }
  }
  async function confirmDelete(): Promise<void> {
    if (!pendingDelete) return;
    const item = pendingDelete;
    setSaving(item.id, true);
    setError("");
    try {
      const next = await deleteRecordType(session.householdId, item.id);
      onRecordTypesChange(() => next);
      setPendingDelete(null);
      setMessage(`${item.name}已删除`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(item.id, false);
    }
  }
  async function saveField(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition | undefined,
    draft: RecordFieldDraft,
  ): Promise<void> {
    const payload = fieldDraftPayload(
      draft,
      field?.kind === "dictionary" && draft.kind === "dictionary",
    );
    const updated = field
      ? await updateRecordField(session.householdId, field.id, payload)
      : await createRecordField(session.householdId, { recordTypeId: recordType.id, ...payload });
    replaceRecordType(updated);
    setFieldEditor(null);
    setMessage(field ? `${recordType.name}的字段已更新` : `${recordType.name}已新增字段`);
  }
  async function toggleField(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
  ): Promise<void> {
    setSaving(field.id, true);
    setError("");
    try {
      const updated = await updateRecordField(session.householdId, field.id, {
        enabled: !field.enabled,
      });
      replaceFieldState(updated, field.id, { enabled: !field.enabled });
      setMessage(`${recordType.name}的“${field.name}”已${field.enabled ? "停用" : "启用"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(field.id, false);
    }
  }
  async function moveField(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
    direction: "up" | "down",
  ): Promise<void> {
    setSaving(field.id, true);
    setError("");
    try {
      replaceRecordType(await moveRecordField(session.householdId, field.id, direction));
      setMessage(`${recordType.name}的${field.name}已${direction === "up" ? "上移" : "下移"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(field.id, false);
    }
  }
  async function confirmDeleteField(): Promise<void> {
    if (!pendingDeleteField) return;
    const { recordType, field } = pendingDeleteField;
    setSaving(field.id, true);
    setError("");
    try {
      replaceRecordType(await deleteRecordField(session.householdId, field.id));
      setPendingDeleteField(null);
      setMessage(`${recordType.name}的“${field.name}”已删除`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(field.id, false);
    }
  }
  async function saveOption(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
    option: RecordFieldDefinition["options"][number] | undefined,
    input: { optionKey?: string; label: string; isDefault: boolean },
  ): Promise<void> {
    const updated = option
      ? await updateRecordFieldOption(session.householdId, option.id, input)
      : await createRecordFieldOption(session.householdId, { recordFieldId: field.id, ...input });
    replaceRecordType(updated);
    setOptionEditor(null);
    setMessage(
      option
        ? `${recordType.name} · ${field.name}的选项已更新`
        : `${recordType.name} · ${field.name}已新增选项`,
    );
  }
  async function toggleOption(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
    option: RecordFieldDefinition["options"][number],
  ): Promise<void> {
    setSaving(option.id, true);
    setError("");
    try {
      const updated = await updateRecordFieldOption(session.householdId, option.id, {
        enabled: !option.enabled,
      });
      replaceOptionState(updated, option.id);
      setMessage(
        `${recordType.name} · ${field.name}的“${option.label}”已${option.enabled ? "停用" : "启用"}`,
      );
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(option.id, false);
    }
  }
  async function moveOption(
    option: RecordFieldDefinition["options"][number],
    direction: "up" | "down",
  ): Promise<void> {
    setSaving(option.id, true);
    setError("");
    try {
      const updated = await moveRecordFieldOption(session.householdId, option.id, direction);
      replaceRecordType(updated);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(option.id, false);
    }
  }
  async function confirmDeleteOption(): Promise<void> {
    if (!pendingDeleteOption) return;
    const { recordType, field, option } = pendingDeleteOption;
    setSaving(option.id, true);
    setError("");
    try {
      replaceRecordType(await deleteRecordFieldOption(session.householdId, option.id));
      setPendingDeleteOption(null);
      setMessage(`${recordType.name} · ${field.name}的“${option.label}”已删除`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(option.id, false);
    }
  }

  const orderedTypes = [...recordTypes].sort(
    (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
  );
  return (
    <Stack spacing={3}>
      <Box>
        <Typography color="text.secondary" variant="overline">
          家庭设置
        </Typography>
        <Typography component="h1" variant="h4">
          记录配置
        </Typography>
        <Typography color="text.secondary">家庭成员共用这里的记录类型和填写规则。</Typography>
      </Box>
      <Card component="section" aria-labelledby="record-types-title">
        <CardContent>
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "space-between", mb: 2 }}
          >
            <Box>
              <Typography component="h2" id="record-types-title" variant="h6">
                记录类型
              </Typography>
              <Typography color="text.secondary" variant="body2">
                每个类型可包含数值、文本和字典字段；备注始终显示但不必填写。
              </Typography>
            </Box>
            {recordTypes.length > 0 && (
              <Button onClick={onAddRecordType} startIcon={<AddIcon />} variant="contained">
                新增记录类型
              </Button>
            )}
          </Stack>
          {recordTypes.length === 0 ? (
            <Stack spacing={1} sx={{ alignItems: "center", py: 5, textAlign: "center" }}>
              <ViewModuleIcon color="disabled" sx={{ fontSize: 48 }} />
              <Typography variant="h6">还没有记录类型</Typography>
              <Typography color="text.secondary">
                先添加一个适合家庭的记录类型，再开始记录照护事实。
              </Typography>
              <Button onClick={onAddRecordType} startIcon={<AddIcon />} variant="contained">
                新增记录类型
              </Button>
            </Stack>
          ) : (
            <Stack divider={<Divider />} spacing={2}>
              {orderedTypes.map((item, index) => (
                <Box key={item.id} sx={{ pt: index === 0 ? 0 : 2 }}>
                  <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start" }}>
                    <RecordTypeIcon color="primary" fontSize="large" icon={item.icon} />
                    <Box sx={{ flex: 1 }}>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center", flexWrap: "wrap" }}
                      >
                        <Typography variant="h6">{item.name}</Typography>
                        <Typography
                          color={item.enabled ? "success.main" : "text.secondary"}
                          variant="body2"
                        >
                          {item.enabled ? "启用" : "停用"}
                        </Typography>
                      </Stack>
                      <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", mt: 1 }}>
                        <Tooltip title="编辑记录类型">
                          <IconButton
                            aria-label={`编辑${item.name}`}
                            onClick={() => onEditRecordType?.(item)}
                            size="small"
                          >
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="上移">
                          <span>
                            <IconButton
                              aria-label={`上移${item.name}`}
                              disabled={index === 0 || savingIds.has(item.id)}
                              onClick={() => void moveType(item, "up")}
                              size="small"
                            >
                              <ArrowUpwardIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="下移">
                          <span>
                            <IconButton
                              aria-label={`下移${item.name}`}
                              disabled={index === orderedTypes.length - 1 || savingIds.has(item.id)}
                              onClick={() => void moveType(item, "down")}
                              size="small"
                            >
                              <ArrowDownwardIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Button
                          aria-label={item.enabled ? `停用${item.name}` : `启用${item.name}`}
                          disabled={savingIds.has(item.id)}
                          onClick={() => void toggleType(item)}
                          size="small"
                          startIcon={item.enabled ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        >
                          {item.enabled ? "停用" : "启用"}
                        </Button>
                        <IconButton
                          aria-label={`删除${item.name}`}
                          disabled={savingIds.has(item.id)}
                          onClick={() => setPendingDelete(item)}
                          size="small"
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                      <Button
                        onClick={() => setFieldEditor({ recordType: item })}
                        size="small"
                        startIcon={<AddIcon />}
                        sx={{ mt: 1 }}
                        variant="outlined"
                      >
                        添加字段
                      </Button>
                      <Stack spacing={1} sx={{ mt: 1 }}>
                        {item.fields.length === 0 ? (
                          <Typography color="text.secondary" variant="body2">
                            仅备注
                          </Typography>
                        ) : (
                          item.fields.map((field, fieldIndex) => (
                            <Card key={field.id} variant="outlined">
                              <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                                  <Typography sx={{ flex: 1 }} variant="body2">
                                    {fieldDescription(field)}
                                    {!field.enabled ? " · 已停用" : ""}
                                  </Typography>
                                  <IconButton
                                    aria-label={`编辑字段${field.name}`}
                                    onClick={() => setFieldEditor({ recordType: item, field })}
                                    size="small"
                                  >
                                    <EditIcon fontSize="small" />
                                  </IconButton>
                                  <IconButton
                                    aria-label={`上移字段${field.name}`}
                                    disabled={fieldIndex === 0}
                                    onClick={() => void moveField(item, field, "up")}
                                    size="small"
                                  >
                                    <ArrowUpwardIcon fontSize="small" />
                                  </IconButton>
                                  <IconButton
                                    aria-label={`下移字段${field.name}`}
                                    disabled={fieldIndex === item.fields.length - 1}
                                    onClick={() => void moveField(item, field, "down")}
                                    size="small"
                                  >
                                    <ArrowDownwardIcon fontSize="small" />
                                  </IconButton>
                                  <Button
                                    aria-label={
                                      field.enabled
                                        ? `停用字段${field.name}`
                                        : `启用字段${field.name}`
                                    }
                                    onClick={() => void toggleField(item, field)}
                                    size="small"
                                  >
                                    {field.enabled ? "停用" : "启用"}
                                  </Button>
                                  <IconButton
                                    aria-label={`删除字段${field.name}`}
                                    onClick={() =>
                                      setPendingDeleteField({ recordType: item, field })
                                    }
                                    size="small"
                                  >
                                    <DeleteOutlineIcon fontSize="small" />
                                  </IconButton>
                                </Stack>
                                {field.kind === "dictionary" && (
                                  <Stack spacing={0.5} sx={{ pl: 1, pt: 1 }}>
                                    {field.options.map((option, optionIndex) => (
                                      <Stack
                                        direction="row"
                                        key={option.id}
                                        spacing={0.5}
                                        sx={{ alignItems: "center" }}
                                      >
                                        <Typography
                                          color={option.enabled ? "text.primary" : "text.disabled"}
                                          sx={{ flex: 1 }}
                                          variant="body2"
                                        >
                                          {option.label}
                                          {option.isDefault ? " · 默认" : ""}
                                          {!option.enabled ? " · 已停用" : ""}
                                        </Typography>
                                        <IconButton
                                          aria-label={`编辑选项${option.label}`}
                                          onClick={() =>
                                            setOptionEditor({ recordType: item, field, option })
                                          }
                                          size="small"
                                        >
                                          <EditIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton
                                          aria-label={`上移选项${option.label}`}
                                          disabled={optionIndex === 0}
                                          onClick={() => void moveOption(option, "up")}
                                          size="small"
                                        >
                                          <ArrowUpwardIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton
                                          aria-label={`下移选项${option.label}`}
                                          disabled={optionIndex === field.options.length - 1}
                                          onClick={() => void moveOption(option, "down")}
                                          size="small"
                                        >
                                          <ArrowDownwardIcon fontSize="small" />
                                        </IconButton>
                                        <Button
                                          aria-label={
                                            option.enabled
                                              ? `停用选项${option.label}`
                                              : `启用选项${option.label}`
                                          }
                                          onClick={() => void toggleOption(item, field, option)}
                                          size="small"
                                        >
                                          {option.enabled ? "停用" : "启用"}
                                        </Button>
                                        <IconButton
                                          aria-label={`删除选项${option.label}`}
                                          onClick={() =>
                                            setPendingDeleteOption({
                                              recordType: item,
                                              field,
                                              option,
                                            })
                                          }
                                          size="small"
                                        >
                                          <DeleteOutlineIcon fontSize="small" />
                                        </IconButton>
                                      </Stack>
                                    ))}
                                    <Button
                                      onClick={() => setOptionEditor({ recordType: item, field })}
                                      size="small"
                                      startIcon={<AddIcon />}
                                    >
                                      添加选项
                                    </Button>
                                  </Stack>
                                )}
                              </CardContent>
                            </Card>
                          ))
                        )}
                      </Stack>
                    </Box>
                  </Stack>
                </Box>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>
      <Card component="section" aria-labelledby="timeline-rule-title">
        <CardContent>
          <Typography component="h2" id="timeline-rule-title" variant="h6">
            时间线规则
          </Typography>
          <Typography color="text.secondary" variant="body2">
            相邻记录在此时间窗口内会聚合展示。
          </Typography>
          <Stack direction="row" spacing={2} sx={{ alignItems: "center", mt: 2 }}>
            <TextField
              inputMode="numeric"
              label="聚合窗口（分钟）"
              onChange={(event) => setGroupWindowMinutes(Number(event.target.value))}
              slotProps={{ htmlInput: { min: 1, max: 120, step: 1 } }}
              type="number"
              value={groupWindowMinutes}
            />
            <Button
              disabled={savingIds.has("config")}
              onClick={() => void saveTimelineRule()}
              startIcon={<SaveIcon />}
              variant="contained"
            >
              保存规则
            </Button>
          </Stack>
        </CardContent>
      </Card>
      {message && (
        <Alert severity="success" role="status">
          {message}
        </Alert>
      )}
      {error && (
        <Alert severity="error" role="alert">
          {error}
        </Alert>
      )}

      <ConfirmDialog
        body="删除后不会影响已经保存的记录。此操作无法撤销。"
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        open={Boolean(pendingDelete)}
        title={`删除${pendingDelete?.name ?? "记录类型"}`}
      />
      <ConfirmDialog
        body={`删除字段“${pendingDeleteField?.field.name ?? ""}”后，历史记录仍会保留旧定义。`}
        onClose={() => setPendingDeleteField(null)}
        onConfirm={() => void confirmDeleteField()}
        open={Boolean(pendingDeleteField)}
        title="删除记录字段"
      />
      <ConfirmDialog
        body={`删除选项“${pendingDeleteOption?.option.label ?? ""}”后，历史记录仍会保留旧值。`}
        onClose={() => setPendingDeleteOption(null)}
        onConfirm={() => void confirmDeleteOption()}
        open={Boolean(pendingDeleteOption)}
        title="删除字典选项"
      />
      <RecordFieldEditorDialog
        field={fieldEditor?.field}
        onClose={() => setFieldEditor(null)}
        onSubmit={(draft) =>
          fieldEditor
            ? saveField(fieldEditor.recordType, fieldEditor.field, draft)
            : Promise.resolve()
        }
        open={Boolean(fieldEditor)}
      />
      <RecordFieldOptionEditorDialog
        onClose={() => setOptionEditor(null)}
        onSubmit={(input) =>
          optionEditor
            ? saveOption(optionEditor.recordType, optionEditor.field, optionEditor.option, input)
            : Promise.resolve()
        }
        open={Boolean(optionEditor)}
        option={optionEditor?.option}
      />
    </Stack>
  );
}
