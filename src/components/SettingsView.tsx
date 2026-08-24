import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditIcon from "@mui/icons-material/Edit";
import RemoveIcon from "@mui/icons-material/Remove";
import SaveIcon from "@mui/icons-material/Save";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import ViewModuleIcon from "@mui/icons-material/ViewModule";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  Tooltip,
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
import { isReadOnlyLegacyRecordType } from "../domain/record-catalog";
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

function NumberSetting({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="field-stack">
      <label className="field-label">{label}</label>
      <div className="number-field-group">
        <Button
          aria-label={`${label}减少`}
          className="step-button"
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          type="button"
        >
          <RemoveIcon fontSize="small" />
        </Button>
        <input
          aria-label={label}
          className="number-input"
          max={max}
          min={min}
          step={1}
          type="number"
          value={value}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
          }}
        />
        <Button
          aria-label={`${label}增加`}
          className="step-button"
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          type="button"
        >
          <AddIcon fontSize="small" />
        </Button>
      </div>
    </div>
  );
}

function fieldKindLabel(field: RecordFieldDefinition): string {
  if (field.kind === "number") return "数值";
  if (field.kind === "text") return "文本";
  return "字典";
}

function fieldDescription(field: RecordFieldDefinition): string {
  return [field.name, fieldKindLabel(field), field.unit, field.required ? "必填" : undefined]
    .filter(Boolean)
    .join(" · ");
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

  async function saveTimelineRule(): Promise<void> {
    setSaving("config", true);
    setError("");
    setMessage("");
    try {
      const next = await updateConfig(session.householdId, { groupWindowMinutes });
      onConfigChange(next);
      setMessage("记录规则已保存");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving("config", false);
    }
  }

  async function toggleType(recordType: RecordTypeDefinition): Promise<void> {
    setSaving(recordType.id, true);
    setError("");
    setMessage("");
    try {
      const updated = await updateRecordType(session.householdId, recordType.id, {
        enabled: !recordType.enabled,
      });
      onRecordTypesChange((current) =>
        current.map((candidate) =>
          candidate.id === updated.id ? { ...candidate, enabled: updated.enabled } : candidate,
        ),
      );
      setMessage(updated.enabled ? `${updated.name}已启用` : `${updated.name}已停用`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(recordType.id, false);
    }
  }

  async function moveType(
    recordType: RecordTypeDefinition,
    direction: "up" | "down",
  ): Promise<void> {
    setSaving(recordType.id, true);
    setError("");
    setMessage("");
    try {
      const nextRecordTypes = await moveRecordType(session.householdId, recordType.id, direction);
      onRecordTypesChange(() => nextRecordTypes);
      setMessage(`${recordType.name}已${direction === "up" ? "上移" : "下移"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(recordType.id, false);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!pendingDelete) return;
    const recordType = pendingDelete;
    setSaving(recordType.id, true);
    setError("");
    setMessage("");
    try {
      const nextRecordTypes = await deleteRecordType(session.householdId, recordType.id);
      onRecordTypesChange(() => nextRecordTypes);
      setPendingDelete(null);
      setMessage(`${recordType.name}已删除`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(recordType.id, false);
    }
  }

  function replaceRecordField(updated: RecordTypeDefinition, fieldId: string): void {
    const updatedField = updated.fields.find((field) => field.id === fieldId);
    if (!updatedField) return;
    onRecordTypesChange((current) =>
      current.map((recordType) =>
        recordType.id === updated.id
          ? {
              ...recordType,
              fields: recordType.fields.map((field) =>
                field.id === updatedField.id ? { ...field, enabled: updatedField.enabled } : field,
              ),
            }
          : recordType,
      ),
    );
  }

  function replaceRecordFieldOption(
    updated: RecordTypeDefinition,
    fieldId: string,
    optionId: string,
  ): void {
    const updatedField = updated.fields.find((field) => field.id === fieldId);
    const updatedOption = updatedField?.options.find((option) => option.id === optionId);
    if (!updatedOption) return;
    onRecordTypesChange((current) =>
      current.map((recordType) =>
        recordType.id === updated.id
          ? {
              ...recordType,
              fields: recordType.fields.map((field) =>
                field.id === fieldId
                  ? {
                      ...field,
                      options: field.options.map((option) =>
                        option.id === updatedOption.id ? updatedOption : option,
                      ),
                    }
                  : field,
              ),
            }
          : recordType,
      ),
    );
  }

  function replaceRecordType(updated: RecordTypeDefinition): void {
    onRecordTypesChange((current) =>
      current.map((recordType) => (recordType.id === updated.id ? updated : recordType)),
    );
  }

  async function saveField(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition | undefined,
    draft: RecordFieldDraft,
  ): Promise<void> {
    const payload = fieldDraftPayload(draft);
    const updated = field
      ? await updateRecordField(session.householdId, field.id, payload)
      : await createRecordField(session.householdId, {
          recordTypeId: recordType.id,
          ...payload,
          name: payload.name,
          kind: payload.kind,
        });
    replaceRecordType(updated);
    setFieldEditor(null);
    setMessage(field ? `${recordType.name}的字段已更新` : `${recordType.name}已新增字段`);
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
      : await createRecordFieldOption(session.householdId, {
          recordFieldId: field.id,
          ...input,
        });
    replaceRecordType(updated);
    setOptionEditor(null);
    setMessage(
      option
        ? `${recordType.name} · ${field.name}的选项已更新`
        : `${recordType.name} · ${field.name}已新增选项`,
    );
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

  async function toggleField(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
  ): Promise<void> {
    setSaving(field.id, true);
    setError("");
    setMessage("");
    try {
      const updated = await updateRecordField(session.householdId, field.id, {
        enabled: !field.enabled,
      });
      replaceRecordField(updated, field.id);
      setMessage(`${recordType.name}的“${field.name}”已${field.enabled ? "停用" : "启用"}`);
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(field.id, false);
    }
  }

  async function toggleOption(
    recordType: RecordTypeDefinition,
    field: RecordFieldDefinition,
    option: RecordFieldDefinition["options"][number],
  ): Promise<void> {
    setSaving(option.id, true);
    setError("");
    setMessage("");
    try {
      const updated = await updateRecordFieldOption(session.householdId, option.id, {
        enabled: !option.enabled,
      });
      replaceRecordFieldOption(updated, field.id, option.id);
      setMessage(
        `${recordType.name} · ${field.name}的“${option.label}”已${option.enabled ? "停用" : "启用"}`,
      );
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(option.id, false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <p className="eyebrow">家庭设置</p>
          <h1>记录配置</h1>
          <p className="muted-text">家庭成员共用这里的记录类型和填写规则。</p>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="record-types-title">
        <div className="section-heading">
          <div>
            <h2 id="record-types-title">记录类型</h2>
            <p>每个类型可包含数值、文本和字典字段；备注始终显示但不必填写。</p>
          </div>
          {recordTypes.length > 0 && (
            <Button
              className="primary-button compact-button"
              onClick={() => onAddRecordType()}
              startIcon={<AddIcon />}
              type="button"
            >
              新增记录类型
            </Button>
          )}
        </div>

        {recordTypes.length === 0 ? (
          <div className="empty-state settings-empty-state">
            <ViewModuleIcon aria-hidden="true" />
            <strong>还没有记录类型</strong>
            <span>先添加一个适合家庭的记录类型，再开始记录照护事实。</span>
            <Button
              className="primary-button"
              onClick={() => onAddRecordType()}
              startIcon={<AddIcon />}
              type="button"
            >
              新增记录类型
            </Button>
          </div>
        ) : (
          <div className="record-type-settings-list">
            {[...recordTypes]
              .sort(
                (left, right) =>
                  left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
              )
              .map((recordType, index, orderedRecordTypes) => {
                const readOnly = isReadOnlyLegacyRecordType(recordType.typeKey);
                return (
                  <article className="record-type-settings-row" key={recordType.id}>
                    <div className="record-type-settings-icon" aria-hidden="true">
                      <RecordTypeIcon icon={recordType.icon} />
                    </div>
                    <div className="record-type-settings-main">
                      <div className="record-type-settings-heading">
                        <strong>{recordType.name}</strong>
                        <span
                          className={
                            recordType.enabled ? "status-pill" : "status-pill status-pill-muted"
                          }
                        >
                          {readOnly ? "历史只读" : recordType.enabled ? "启用" : "停用"}
                        </span>
                        {!readOnly && (
                          <div className="record-type-settings-actions">
                            <Tooltip title="编辑记录类型">
                              <IconButton
                                aria-label={`编辑${recordType.name}`}
                                disabled={savingIds.has(recordType.id)}
                                onClick={() => onEditRecordType?.(recordType)}
                                size="small"
                              >
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="上移">
                              <span>
                                <IconButton
                                  aria-label={`上移${recordType.name}`}
                                  disabled={
                                    index === 0 ||
                                    savingIds.has(recordType.id) ||
                                    orderedRecordTypes[index - 1] === undefined
                                  }
                                  onClick={() => void moveType(recordType, "up")}
                                  size="small"
                                >
                                  <ArrowUpwardIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="下移">
                              <span>
                                <IconButton
                                  aria-label={`下移${recordType.name}`}
                                  disabled={
                                    index === orderedRecordTypes.length - 1 ||
                                    savingIds.has(recordType.id) ||
                                    orderedRecordTypes[index + 1] === undefined
                                  }
                                  onClick={() => void moveType(recordType, "down")}
                                  size="small"
                                >
                                  <ArrowDownwardIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="永久删除">
                              <IconButton
                                aria-label={`删除${recordType.name}`}
                                disabled={savingIds.has(recordType.id)}
                                onClick={() => setPendingDelete(recordType)}
                                size="small"
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </div>
                        )}
                      </div>
                      {!readOnly && (
                        <Button
                          aria-label={`新增字段到${recordType.name}`}
                          onClick={() => setFieldEditor({ recordType })}
                          size="small"
                          startIcon={<AddIcon />}
                          type="button"
                          variant="outlined"
                        >
                          添加字段
                        </Button>
                      )}
                      <div className="record-type-field-list">
                        {recordType.fields.length === 0 ? (
                          <span>仅备注</span>
                        ) : (
                          recordType.fields.map((field, fieldIndex) => (
                            <div className="record-field-settings-row" key={field.id}>
                              <div className="record-field-settings-main">
                                <span className="field-summary-chip">
                                  {fieldDescription(field)}
                                  {field.enabled ? "" : " · 已停用"}
                                </span>
                                {!readOnly && (
                                  <Stack direction="row" spacing={0.25}>
                                    <Tooltip title="编辑字段">
                                      <IconButton
                                        aria-label={`编辑字段${field.name}`}
                                        disabled={savingIds.has(field.id)}
                                        onClick={() => setFieldEditor({ recordType, field })}
                                        size="small"
                                      >
                                        <EditIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                    <Tooltip title="上移字段">
                                      <span>
                                        <IconButton
                                          aria-label={`上移字段${field.name}`}
                                          disabled={fieldIndex === 0 || savingIds.has(field.id)}
                                          onClick={() => void moveField(recordType, field, "up")}
                                          size="small"
                                        >
                                          <ArrowUpwardIcon fontSize="small" />
                                        </IconButton>
                                      </span>
                                    </Tooltip>
                                    <Tooltip title="下移字段">
                                      <span>
                                        <IconButton
                                          aria-label={`下移字段${field.name}`}
                                          disabled={
                                            fieldIndex === recordType.fields.length - 1 ||
                                            savingIds.has(field.id)
                                          }
                                          onClick={() => void moveField(recordType, field, "down")}
                                          size="small"
                                        >
                                          <ArrowDownwardIcon fontSize="small" />
                                        </IconButton>
                                      </span>
                                    </Tooltip>
                                    <Tooltip title="删除字段">
                                      <IconButton
                                        aria-label={`删除字段${field.name}`}
                                        disabled={savingIds.has(field.id)}
                                        onClick={() => setPendingDeleteField({ recordType, field })}
                                        size="small"
                                      >
                                        <DeleteOutlineIcon fontSize="small" />
                                      </IconButton>
                                    </Tooltip>
                                  </Stack>
                                )}
                                {field.kind === "dictionary" && (
                                  <Stack spacing={0.5}>
                                    <div className="record-option-settings-list">
                                      {field.options.map((option, optionIndex) => (
                                        <Stack direction="row" key={option.id} spacing={0.25}>
                                          <Button
                                            aria-label={`${option.enabled ? "停用" : "启用"}选项${option.label}`}
                                            aria-pressed={option.enabled}
                                            className={
                                              option.enabled
                                                ? "field-option-toggle"
                                                : "field-option-toggle field-option-toggle-disabled"
                                            }
                                            disabled={readOnly || savingIds.has(option.id)}
                                            onClick={() =>
                                              void toggleOption(recordType, field, option)
                                            }
                                            type="button"
                                          >
                                            {option.label}
                                            {option.isDefault ? " · 默认" : ""}
                                          </Button>
                                          {!readOnly && (
                                            <>
                                              <IconButton
                                                aria-label={`编辑选项${option.label}`}
                                                disabled={savingIds.has(option.id)}
                                                onClick={() =>
                                                  setOptionEditor({ recordType, field, option })
                                                }
                                                size="small"
                                              >
                                                <EditIcon fontSize="small" />
                                              </IconButton>
                                              <IconButton
                                                aria-label={`上移选项${option.label}`}
                                                disabled={
                                                  optionIndex === 0 || savingIds.has(option.id)
                                                }
                                                onClick={() => void moveOption(option, "up")}
                                                size="small"
                                              >
                                                <ArrowUpwardIcon fontSize="small" />
                                              </IconButton>
                                              <IconButton
                                                aria-label={`下移选项${option.label}`}
                                                disabled={
                                                  optionIndex === field.options.length - 1 ||
                                                  savingIds.has(option.id)
                                                }
                                                onClick={() => void moveOption(option, "down")}
                                                size="small"
                                              >
                                                <ArrowDownwardIcon fontSize="small" />
                                              </IconButton>
                                              <IconButton
                                                aria-label={`删除选项${option.label}`}
                                                disabled={savingIds.has(option.id)}
                                                onClick={() =>
                                                  setPendingDeleteOption({
                                                    recordType,
                                                    field,
                                                    option,
                                                  })
                                                }
                                                size="small"
                                              >
                                                <DeleteOutlineIcon fontSize="small" />
                                              </IconButton>
                                            </>
                                          )}
                                        </Stack>
                                      ))}
                                    </div>
                                    {!readOnly && (
                                      <Button
                                        aria-label={`新增选项到${field.name}`}
                                        onClick={() => setOptionEditor({ recordType, field })}
                                        size="small"
                                        startIcon={<AddIcon />}
                                        sx={{ alignSelf: "flex-start" }}
                                      >
                                        添加选项
                                      </Button>
                                    )}
                                  </Stack>
                                )}
                              </div>
                              {!readOnly && (
                                <Button
                                  aria-label={`${field.enabled ? "停用" : "启用"}字段${field.name}`}
                                  className="icon-button compact-icon-button"
                                  disabled={savingIds.has(field.id)}
                                  onClick={() => void toggleField(recordType, field)}
                                  type="button"
                                >
                                  {field.enabled ? <VisibilityOffIcon /> : <VisibilityIcon />}
                                </Button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    {!readOnly && (
                      <Button
                        aria-label={`${recordType.enabled ? "停用" : "启用"}${recordType.name}`}
                        className="secondary-button compact-button"
                        disabled={savingIds.has(recordType.id)}
                        onClick={() => void toggleType(recordType)}
                        type="button"
                      >
                        {recordType.enabled ? <VisibilityOffIcon /> : <VisibilityIcon />}
                        {recordType.enabled ? "停用" : "启用"}
                      </Button>
                    )}
                  </article>
                );
              })}
          </div>
        )}
      </section>

      <section className="settings-card" aria-labelledby="timeline-rule-title">
        <div className="section-heading">
          <div>
            <h2 id="timeline-rule-title">时间线</h2>
            <p>相近时间的记录会在列表中归为一组。</p>
          </div>
        </div>
        <div className="form-grid settings-grid">
          <NumberSetting
            label="时间线聚合（分钟）"
            max={120}
            min={1}
            value={groupWindowMinutes}
            onChange={setGroupWindowMinutes}
          />
        </div>
        <div className="settings-actions">
          <Button
            className="secondary-button"
            disabled={savingIds.has("config")}
            onClick={() => void saveTimelineRule()}
            startIcon={<SaveIcon />}
            type="button"
          >
            保存规则
          </Button>
        </div>
      </section>

      <section className="settings-card invite-card" aria-labelledby="invite-title">
        <div>
          <h2 id="invite-title">家庭邀请码</h2>
          <p>邀请照护者加入“{session.householdName}”。</p>
        </div>
        <code>{session.inviteCode || "加入家庭时使用的邀请码"}</code>
      </section>

      {message && (
        <p className="success-message" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      <Dialog
        aria-labelledby="delete-record-type-title"
        onClose={() => {
          if (!pendingDelete || !savingIds.has(pendingDelete.id)) setPendingDelete(null);
        }}
        open={pendingDelete !== null}
      >
        <DialogTitle id="delete-record-type-title">
          删除{pendingDelete?.name ?? "记录类型"}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>删除后不会影响已经保存的记录。此操作无法撤销。</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            disabled={pendingDelete ? savingIds.has(pendingDelete.id) : false}
            onClick={() => setPendingDelete(null)}
          >
            取消
          </Button>
          <Button
            color="error"
            disabled={pendingDelete ? savingIds.has(pendingDelete.id) : false}
            onClick={() => void confirmDelete()}
            variant="contained"
          >
            确认删除
          </Button>
        </DialogActions>
      </Dialog>

      <RecordFieldEditorDialog
        field={fieldEditor?.field}
        onClose={() => setFieldEditor(null)}
        onSubmit={(draft) =>
          fieldEditor
            ? saveField(fieldEditor.recordType, fieldEditor.field, draft)
            : Promise.resolve()
        }
        open={fieldEditor !== null}
      />

      <RecordFieldOptionEditorDialog
        onClose={() => setOptionEditor(null)}
        onSubmit={(input) =>
          optionEditor
            ? saveOption(optionEditor.recordType, optionEditor.field, optionEditor.option, input)
            : Promise.resolve()
        }
        open={optionEditor !== null}
        option={optionEditor?.option}
      />

      <Dialog
        onClose={() => {
          if (!pendingDeleteField || !savingIds.has(pendingDeleteField.field.id)) {
            setPendingDeleteField(null);
          }
        }}
        open={pendingDeleteField !== null}
      >
        <DialogTitle>删除字段{pendingDeleteField?.field.name ?? ""}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            删除后不能恢复，已经保存的记录仍会保留自己的数据快照。
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDeleteField(null)}>取消</Button>
          <Button color="error" onClick={() => void confirmDeleteField()} variant="contained">
            确认删除字段
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        onClose={() => {
          if (!pendingDeleteOption || !savingIds.has(pendingDeleteOption.option.id)) {
            setPendingDeleteOption(null);
          }
        }}
        open={pendingDeleteOption !== null}
      >
        <DialogTitle>删除选项{pendingDeleteOption?.option.label ?? ""}</DialogTitle>
        <DialogContent>
          <DialogContentText>删除后不能恢复，历史记录中的快照不受影响。</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDeleteOption(null)}>取消</Button>
          <Button color="error" onClick={() => void confirmDeleteOption()} variant="contained">
            确认删除选项
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
