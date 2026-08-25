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
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Stack,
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
import { useAppFeedback } from "./AppFeedback";
import NumberField from "./NumberField";
import RecordFieldEditorDialog, {
  fieldDraftPayload,
  type RecordFieldDraft,
} from "./RecordFieldEditorDialog";
import RecordFieldOptionEditorDialog from "./RecordFieldOptionEditorDialog";
import type {
  Baby,
  HouseholdConfig,
  RecordFieldDefinition,
  RecordTypeDefinition,
  Session,
} from "../types/app";

function fieldKindLabel(field: RecordFieldDefinition): string {
  return field.kind === "number" ? "数值" : field.kind === "text" ? "文本" : "字典";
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
  babies = [],
  babyId = null,
  onConfigChange,
  onRecordTypesChange,
  onAddRecordType,
  onDeleteBaby,
  onEditRecordType,
}: {
  session: Session;
  config: HouseholdConfig;
  recordTypes: RecordTypeDefinition[];
  babies?: Baby[];
  babyId?: string | null;
  onConfigChange: (config: HouseholdConfig) => void;
  onRecordTypesChange: (
    update: (recordTypes: RecordTypeDefinition[]) => RecordTypeDefinition[],
  ) => void;
  onAddRecordType: () => void;
  onDeleteBaby?: (baby: Baby) => Promise<void>;
  onEditRecordType?: (recordType: RecordTypeDefinition) => void;
}) {
  const { showSnackbar } = useAppFeedback();
  const [groupWindowMinutes, setGroupWindowMinutes] = useState(String(config.groupWindowMinutes));
  const [groupWindowError, setGroupWindowError] = useState("");
  const [savingIds, setSavingIds] = useState<Set<string>>(() => new Set());
  const [pendingDelete, setPendingDelete] = useState<RecordTypeDefinition | null>(null);
  const [pendingDeleteBaby, setPendingDeleteBaby] = useState<Baby | null>(null);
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

  useEffect(() => {
    setGroupWindowMinutes(String(config.groupWindowMinutes));
    setGroupWindowError("");
  }, [config.groupWindowMinutes]);
  function setSaving(id: string, saving: boolean): void {
    setSavingIds((current) => {
      const next = new Set(current);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  function showError(cause: unknown): void {
    showSnackbar(cause instanceof ApiError ? cause.message : "保存失败，请稍后重试", "error");
  }
  function showSuccess(message: string): void {
    showSnackbar(message, "success");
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
    const minutes = Number(groupWindowMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
      setGroupWindowError("请输入 1 到 120 之间的整数");
      return;
    }
    setGroupWindowError("");
    setSaving("config", true);
    try {
      onConfigChange(await updateConfig(session.householdId, { groupWindowMinutes: minutes }));
      showSuccess("记录规则已保存");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving("config", false);
    }
  }
  async function toggleType(item: RecordTypeDefinition): Promise<void> {
    setSaving(item.id, true);
    try {
      const updated = await updateRecordType(session.householdId, item.id, {
        enabled: !item.enabled,
      });
      replaceRecordType(updated);
      showSuccess(`${updated.name}已${updated.enabled ? "启用" : "停用"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(item.id, false);
    }
  }
  async function moveType(item: RecordTypeDefinition, direction: "up" | "down"): Promise<void> {
    setSaving(item.id, true);
    try {
      const next = await moveRecordType(session.householdId, item.id, direction);
      onRecordTypesChange(() => next);
      showSuccess(`${item.name}已${direction === "up" ? "上移" : "下移"}`);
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
    try {
      const next = await deleteRecordType(session.householdId, item.id);
      onRecordTypesChange(() => next);
      setPendingDelete(null);
      showSuccess(`${item.name}已删除`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(item.id, false);
    }
  }
  async function confirmDeleteBaby(): Promise<void> {
    if (!pendingDeleteBaby || babies.length <= 1 || !onDeleteBaby) return;
    const baby = pendingDeleteBaby;
    const savingId = `baby:${baby.id}`;
    setSaving(savingId, true);
    try {
      await onDeleteBaby(baby);
      setPendingDeleteBaby(null);
      showSuccess(`${baby.name}已删除`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(savingId, false);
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
    showSuccess(field ? `${recordType.name}的字段已更新` : `${recordType.name}已新增字段`);
  }
  async function toggleField(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
  ): Promise<void> {
    setSaving(field.id, true);
    try {
      const updated = await updateRecordField(session.householdId, field.id, {
        enabled: !field.enabled,
      });
      replaceFieldState(updated, field.id, { enabled: !field.enabled });
      showSuccess(`${recordType.name}的“${field.name}”已${field.enabled ? "停用" : "启用"}`);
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
    try {
      replaceRecordType(await moveRecordField(session.householdId, field.id, direction));
      showSuccess(`${recordType.name}的${field.name}已${direction === "up" ? "上移" : "下移"}`);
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
    try {
      replaceRecordType(await deleteRecordField(session.householdId, field.id));
      setPendingDeleteField(null);
      showSuccess(`${recordType.name}的“${field.name}”已删除`);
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
    showSuccess(
      option
        ? `${recordType.name}：${field.name}的选项已更新`
        : `${recordType.name}：${field.name}已新增选项`,
    );
  }
  async function toggleOption(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
    option: RecordFieldDefinition["options"][number],
  ): Promise<void> {
    setSaving(option.id, true);
    try {
      const updated = await updateRecordFieldOption(session.householdId, option.id, {
        enabled: !option.enabled,
      });
      replaceOptionState(updated, option.id);
      showSuccess(
        `${recordType.name}：${field.name}的“${option.label}”已${option.enabled ? "停用" : "启用"}`,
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
    try {
      replaceRecordType(await deleteRecordFieldOption(session.householdId, option.id));
      setPendingDeleteOption(null);
      showSuccess(`${recordType.name}：${field.name}的“${option.label}”已删除`);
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
      <Card component="section" aria-labelledby="household-info-title">
        <CardHeader
          title="家庭"
          titleTypographyProps={{ component: "h2", id: "household-info-title", variant: "h6" }}
        />
        <CardContent sx={{ pt: 0 }}>
          <Stack spacing={2}>
            <Stack direction={{ sm: "row", xs: "column" }} spacing={3}>
              <Box sx={{ flex: 1 }}>
                <Typography color="text.secondary" variant="body2">
                  家庭名称
                </Typography>
                <Typography>{session.householdName}</Typography>
              </Box>
              <Box sx={{ flex: 1 }}>
                <Typography color="text.secondary" variant="body2">
                  家庭邀请码
                </Typography>
                <Typography sx={{ fontFamily: "monospace", fontWeight: 700 }}>
                  {session.inviteCode}
                </Typography>
              </Box>
            </Stack>
            {babies.length > 0 && (
              <>
                <Divider />
                <Stack spacing={1}>
                  <Typography variant="subtitle1">宝宝</Typography>
                  <List disablePadding>
                    {babies.map((baby, index) => {
                      const canDelete = babies.length > 1 && Boolean(onDeleteBaby);
                      const savingId = `baby:${baby.id}`;
                      return (
                        <ListItem
                          disableGutters
                          divider={index < babies.length - 1}
                          key={baby.id}
                          secondaryAction={
                            onDeleteBaby ? (
                              <Tooltip
                                title={canDelete ? "删除宝宝" : "至少保留一个宝宝，无法删除"}
                              >
                                <span>
                                  <IconButton
                                    aria-label={`删除${baby.name}`}
                                    color="error"
                                    disabled={!canDelete || savingIds.has(savingId)}
                                    onClick={() => setPendingDeleteBaby(baby)}
                                    size="small"
                                  >
                                    <DeleteOutlineIcon fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            ) : undefined
                          }
                        >
                          <ListItemText
                            primary={baby.name}
                            secondary={baby.id === babyId ? "当前宝宝" : undefined}
                          />
                        </ListItem>
                      );
                    })}
                  </List>
                </Stack>
              </>
            )}
          </Stack>
        </CardContent>
      </Card>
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
              <Typography variant="h6">暂无记录类型</Typography>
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
                        <Chip
                          color={item.enabled ? "success" : "default"}
                          label={item.enabled ? "启用" : "停用"}
                          size="small"
                          variant="outlined"
                        />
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
                          color={item.enabled ? "warning" : "success"}
                          disabled={savingIds.has(item.id)}
                          onClick={() => void toggleType(item)}
                          size="small"
                          startIcon={item.enabled ? <VisibilityOffIcon /> : <VisibilityIcon />}
                          variant="outlined"
                        >
                          {item.enabled ? "停用" : "启用"}
                        </Button>
                        <IconButton
                          aria-label={`删除${item.name}`}
                          color="error"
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
                            暂无字段配置
                          </Typography>
                        ) : (
                          item.fields.map((field, fieldIndex) => (
                            <Card key={field.id} variant="outlined">
                              <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                                <Stack spacing={1.5}>
                                  <Stack
                                    direction={{ sm: "row", xs: "column" }}
                                    spacing={1}
                                    sx={{ alignItems: { sm: "center", xs: "stretch" } }}
                                  >
                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                      <Typography variant="subtitle1">{field.name}</Typography>
                                      <Stack
                                        direction="row"
                                        spacing={0.75}
                                        useFlexGap
                                        sx={{ flexWrap: "wrap", mt: 0.5 }}
                                      >
                                        <Chip
                                          color="primary"
                                          label={fieldKindLabel(field)}
                                          size="small"
                                          variant="outlined"
                                        />
                                        {field.unit && (
                                          <Chip
                                            label={`单位 ${field.unit}`}
                                            size="small"
                                            variant="outlined"
                                          />
                                        )}
                                        {field.required && (
                                          <Chip
                                            color="error"
                                            label="必填"
                                            size="small"
                                            variant="outlined"
                                          />
                                        )}
                                        {!field.enabled && (
                                          <Chip label="已停用" size="small" variant="outlined" />
                                        )}
                                      </Stack>
                                    </Box>
                                    <Stack
                                      direction="row"
                                      spacing={0.5}
                                      useFlexGap
                                      sx={{ flexWrap: "wrap" }}
                                    >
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
                                        color={field.enabled ? "warning" : "success"}
                                        disabled={savingIds.has(field.id)}
                                        onClick={() => void toggleField(item, field)}
                                        size="small"
                                        variant="outlined"
                                      >
                                        {field.enabled ? "停用" : "启用"}
                                      </Button>
                                      <IconButton
                                        aria-label={`删除字段${field.name}`}
                                        color="error"
                                        disabled={savingIds.has(field.id)}
                                        onClick={() =>
                                          setPendingDeleteField({ recordType: item, field })
                                        }
                                        size="small"
                                      >
                                        <DeleteOutlineIcon fontSize="small" />
                                      </IconButton>
                                    </Stack>
                                  </Stack>
                                  {field.kind === "dictionary" && (
                                    <List dense disablePadding>
                                      {field.options.map((option, optionIndex) => (
                                        <ListItem
                                          disableGutters
                                          divider={optionIndex < field.options.length - 1}
                                          key={option.id}
                                          sx={{
                                            alignItems: { sm: "center", xs: "flex-start" },
                                            flexDirection: { sm: "row", xs: "column" },
                                            gap: 1,
                                            py: 1,
                                          }}
                                        >
                                          <ListItemText
                                            disableTypography
                                            primary={
                                              <Stack
                                                direction="row"
                                                spacing={0.75}
                                                useFlexGap
                                                sx={{
                                                  alignItems: "center",
                                                  flexWrap: "wrap",
                                                }}
                                              >
                                                <Typography
                                                  color={
                                                    option.enabled
                                                      ? "text.primary"
                                                      : "text.disabled"
                                                  }
                                                  variant="body2"
                                                >
                                                  {option.label}
                                                </Typography>
                                                {option.isDefault && (
                                                  <Chip
                                                    color="primary"
                                                    label="默认"
                                                    size="small"
                                                    variant="outlined"
                                                  />
                                                )}
                                                {!option.enabled && (
                                                  <Chip
                                                    label="已停用"
                                                    size="small"
                                                    variant="outlined"
                                                  />
                                                )}
                                              </Stack>
                                            }
                                            sx={{ flex: 1, minWidth: 0, m: 0 }}
                                          />
                                          <Stack
                                            direction="row"
                                            spacing={0.5}
                                            useFlexGap
                                            sx={{ flexWrap: "wrap" }}
                                          >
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
                                              color={option.enabled ? "warning" : "success"}
                                              disabled={savingIds.has(option.id)}
                                              onClick={() => void toggleOption(item, field, option)}
                                              size="small"
                                              variant="outlined"
                                            >
                                              {option.enabled ? "停用" : "启用"}
                                            </Button>
                                            <IconButton
                                              aria-label={`删除选项${option.label}`}
                                              color="error"
                                              disabled={savingIds.has(option.id)}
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
                                        </ListItem>
                                      ))}
                                      <ListItem disableGutters sx={{ pt: 1 }}>
                                        <Button
                                          onClick={() =>
                                            setOptionEditor({ recordType: item, field })
                                          }
                                          size="small"
                                          startIcon={<AddIcon />}
                                        >
                                          添加选项
                                        </Button>
                                      </ListItem>
                                    </List>
                                  )}
                                </Stack>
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
          <Stack
            direction={{ sm: "row", xs: "column" }}
            spacing={2}
            sx={{ alignItems: { sm: "center", xs: "stretch" }, mt: 2 }}
          >
            <NumberField
              error={Boolean(groupWindowError)}
              helperText={groupWindowError || undefined}
              label="聚合窗口（分钟）"
              max={120}
              min={1}
              onChange={(value) => {
                setGroupWindowMinutes(value);
                setGroupWindowError("");
              }}
              step={1}
              sx={{ flex: 1, minWidth: 0 }}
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
      <ConfirmDialog
        body="删除后不会影响已经保存的记录。此操作无法撤销。"
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        open={Boolean(pendingDelete)}
        title={`删除${pendingDelete?.name ?? "记录类型"}`}
      />
      <ConfirmDialog
        body={`删除后将同时删除“${pendingDeleteBaby?.name ?? "该宝宝"}”的全部记录，且无法恢复。`}
        confirmLabel="删除宝宝"
        onClose={() => setPendingDeleteBaby(null)}
        onConfirm={() => void confirmDeleteBaby()}
        open={Boolean(pendingDeleteBaby)}
        title="删除宝宝"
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
