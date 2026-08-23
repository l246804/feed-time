import { Button } from "@base-ui/react/button";
import { Select } from "@base-ui/react/select";
import { useState } from "react";
import { ApiError, createRecordType } from "../api";
import type { RecordFieldKind, RecordTypeDefinition, Session } from "../types/app";
import AppPage from "./AppPage";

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

function dictionaryOptions(text: string): string[] {
  return text
    .split(/[\n,，]/)
    .map((option) => option.trim())
    .filter(Boolean);
}

export default function RecordTypeEditorView({
  session,
  onBack,
  onSaved,
}: {
  session: Session;
  onBack: () => void;
  onSaved: (recordType: RecordTypeDefinition) => void;
}) {
  const [name, setName] = useState("");
  const [fields, setFields] = useState<DraftField[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateField(id: string, patch: Partial<DraftField>): void {
    setFields((current) =>
      current.map((field) => (field.id === id ? { ...field, ...patch } : field)),
    );
  }

  async function save(): Promise<void> {
    if (!name.trim()) {
      setError("请填写类型名称");
      return;
    }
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
    setSaving(true);
    setError("");
    try {
      const created = await createRecordType(session.householdId, {
        name: name.trim(),
        fields: fields.map((field) => ({
          name: field.name.trim(),
          kind: field.kind,
          required: field.required,
          ...(field.kind === "number"
            ? { unit: field.unit.trim() || undefined, step: field.step }
            : {}),
          ...(field.kind === "dictionary" ? { options: dictionaryOptions(field.optionsText) } : {}),
        })),
      });
      onSaved(created);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "记录类型保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppPage
      backLabel="设置"
      className="record-type-editor-page"
      eyebrow="家庭记录配置"
      footer={
        <div className="app-page-actions editor-actions">
          <Button className="secondary-button" onClick={onBack} type="button">
            取消
          </Button>
          <Button
            aria-label="保存类型"
            className="primary-button"
            disabled={saving}
            onClick={() => void save()}
            type="button"
          >
            <span aria-hidden="true" className="i-lucide-check" />
            {saving ? "保存中…" : "保存类型"}
          </Button>
        </div>
      }
      onBack={onBack}
      title="新增记录类型"
    >
      <div className="app-page-content type-editor-content">
        <section className="settings-card type-basics-card" aria-labelledby="type-basics-title">
          <div className="section-heading">
            <div>
              <h2 id="type-basics-title">类型名称</h2>
              <p>名称会显示在新增页、时间线和详情中。</p>
            </div>
          </div>
          <input
            aria-label="类型名称"
            autoFocus
            className="text-input"
            maxLength={40}
            placeholder="例如：用药、睡眠、辅食"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </section>

        <section className="settings-card" aria-labelledby="type-fields-title">
          <div className="section-heading">
            <div>
              <h2 id="type-fields-title">需要填写的数据</h2>
              <p>备注会自动加入每条记录，这里只添加额外字段。</p>
            </div>
            <Button
              aria-label="添加字段"
              className="secondary-button compact-button"
              onClick={() => setFields((current) => [...current, newDraftField(current.length)])}
              type="button"
            >
              <span aria-hidden="true" className="i-lucide-plus" />
              添加字段
            </Button>
          </div>

          {fields.length === 0 ? (
            <div className="empty-state compact-empty-state">
              <strong>只记录备注也可以</strong>
              <span>需要数值、文本或字典时再添加字段。</span>
            </div>
          ) : (
            <div className="type-field-list">
              {fields.map((field, index) => (
                <article className="type-field-card" key={field.id}>
                  <div className="type-field-heading">
                    <strong>字段 {index + 1}</strong>
                    <Button
                      aria-label={`移除字段 ${index + 1}`}
                      className="icon-button"
                      onClick={() =>
                        setFields((current) => current.filter((item) => item.id !== field.id))
                      }
                      type="button"
                    >
                      <span aria-hidden="true" className="i-lucide-trash-2" />
                    </Button>
                  </div>
                  <div className="form-grid">
                    <div className="field-stack">
                      <label className="field-label" htmlFor={`${field.id}-name`}>
                        字段名称
                      </label>
                      <input
                        aria-label={`字段名称 ${index + 1}`}
                        className="text-input"
                        id={`${field.id}-name`}
                        placeholder="例如：剂量"
                        value={field.name}
                        onChange={(event) => updateField(field.id, { name: event.target.value })}
                      />
                    </div>
                    <div className="field-stack">
                      <label className="field-label" htmlFor={`${field.id}-kind`}>
                        数据类型
                      </label>
                      <Select.Root
                        itemToStringLabel={(kind) =>
                          fieldKindOptions.find((option) => option.value === kind)?.label ??
                          String(kind)
                        }
                        value={field.kind}
                        onValueChange={(kind) => {
                          if (kind !== null) {
                            updateField(field.id, { kind: kind as RecordFieldKind });
                          }
                        }}
                      >
                        <Select.Trigger
                          aria-label={`字段类型 ${index + 1}`}
                          className="select-trigger"
                          id={`${field.id}-kind`}
                        >
                          <Select.Value className="select-value" />
                          <Select.Icon>
                            <span aria-hidden="true" className="i-lucide-chevron-down" />
                          </Select.Icon>
                        </Select.Trigger>
                        <Select.Portal>
                          <Select.Positioner className="select-positioner" sideOffset={4}>
                            <Select.Popup className="select-popup">
                              <Select.List>
                                {fieldKindOptions.map((option) => (
                                  <Select.Item
                                    className="select-item"
                                    key={option.value}
                                    value={option.value}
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
                  </div>

                  {field.kind === "number" && (
                    <div className="form-grid">
                      <div className="field-stack">
                        <label className="field-label" htmlFor={`${field.id}-unit`}>
                          单位（可选）
                        </label>
                        <input
                          className="text-input"
                          id={`${field.id}-unit`}
                          placeholder="ml、分钟、°C"
                          value={field.unit}
                          onChange={(event) => updateField(field.id, { unit: event.target.value })}
                        />
                      </div>
                      <div className="field-stack">
                        <label className="field-label" htmlFor={`${field.id}-step`}>
                          每次增减
                        </label>
                        <input
                          className="text-input"
                          id={`${field.id}-step`}
                          min="0.01"
                          step="any"
                          type="number"
                          value={field.step}
                          onChange={(event) =>
                            updateField(field.id, { step: Number(event.target.value) || 1 })
                          }
                        />
                      </div>
                    </div>
                  )}

                  {field.kind === "dictionary" && (
                    <div className="field-stack">
                      <label className="field-label" htmlFor={`${field.id}-options`}>
                        字典选项
                      </label>
                      <textarea
                        aria-label={`字典选项 ${index + 1}`}
                        className="text-input note-input"
                        id={`${field.id}-options`}
                        placeholder="每行一个选项，例如：\n口服\n外用"
                        value={field.optionsText}
                        onChange={(event) =>
                          updateField(field.id, { optionsText: event.target.value })
                        }
                      />
                    </div>
                  )}

                  <label className="check-label">
                    <input
                      checked={field.required}
                      type="checkbox"
                      onChange={(event) =>
                        updateField(field.id, { required: event.target.checked })
                      }
                    />
                    <span>此字段必填</span>
                  </label>
                </article>
              ))}
            </div>
          )}
        </section>

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}
      </div>
    </AppPage>
  );
}
