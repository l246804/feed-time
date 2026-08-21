import { Button } from "@base-ui/react/button";
import { NumberField } from "@base-ui/react/number-field";
import { useEffect, useMemo, useState } from "react";
import {
  addDictionaryItem,
  ApiError,
  deleteDictionaryItem,
  updateConfig,
  updateDictionaryItem,
} from "../api";
import type { DictionaryItem, DictionaryKind, HouseholdConfig, Session } from "../types/app";

const dictionaryLabels: Record<DictionaryKind, string> = {
  diaper_amount: "尿布量",
  diaper_shape: "大便形状",
  diaper_color: "大便颜色",
  special_event: "特殊事件",
};

interface DraftItem {
  label: string;
  sortOrder: number;
}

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
    <NumberField.Root
      className="field-stack"
      max={max}
      min={min}
      step={1}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
    >
      <label className="field-label">{label}</label>
      <NumberField.Group className="number-field-group">
        <NumberField.Decrement aria-label={`${label}减少`} className="step-button">
          <span aria-hidden="true" className="i-lucide-minus" />
        </NumberField.Decrement>
        <NumberField.Input aria-label={label} className="number-input" />
        <NumberField.Increment aria-label={`${label}增加`} className="step-button">
          <span aria-hidden="true" className="i-lucide-plus" />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}

function dictionaryItems(config: HouseholdConfig, kind: DictionaryKind): DictionaryItem[] {
  return [...config.dictionaries[kind]].sort(
    (left, right) => left.sortOrder - right.sortOrder || left.label.localeCompare(right.label),
  );
}

export default function SettingsView({
  session,
  config,
  onConfigChange,
}: {
  session: Session;
  config: HouseholdConfig;
  onConfigChange: (config: HouseholdConfig) => void;
}) {
  const [mlStep, setMlStep] = useState(config.mlStep);
  const [groupWindowMinutes, setGroupWindowMinutes] = useState(config.groupWindowMinutes);
  const [drafts, setDrafts] = useState<Record<string, DraftItem>>({});
  const [newKind, setNewKind] = useState<DictionaryKind>("special_event");
  const [newLabel, setNewLabel] = useState("");
  const [newSortOrder, setNewSortOrder] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setMlStep(config.mlStep);
    setGroupWindowMinutes(config.groupWindowMinutes);
    setDrafts(
      Object.fromEntries(
        Object.values(config.dictionaries)
          .flat()
          .map((item) => [item.id, { label: item.label, sortOrder: item.sortOrder }]),
      ),
    );
  }, [config]);

  const allItems = useMemo(() => Object.values(config.dictionaries).flat(), [config]);

  function showError(cause: unknown): void {
    setMessage("");
    setError(cause instanceof ApiError ? cause.message : "保存失败，请稍后重试");
  }

  async function saveConfig(): Promise<void> {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const next = await updateConfig(session.householdId, { mlStep, groupWindowMinutes });
      onConfigChange(next);
      setMessage("配置已保存");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(false);
    }
  }

  async function saveItem(item: DictionaryItem): Promise<void> {
    const draft = drafts[item.id];
    if (!draft) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const next = await updateDictionaryItem(session.householdId, item.id, {
        label: draft.label,
        sortOrder: draft.sortOrder,
      });
      onConfigChange(next);
      setMessage("字典已保存");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(false);
    }
  }

  async function toggleItem(item: DictionaryItem, key: "enabled" | "isDefault"): Promise<void> {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const next = await updateDictionaryItem(session.householdId, item.id, { [key]: !item[key] });
      onConfigChange(next);
      setMessage("字典已保存");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(item: DictionaryItem): Promise<void> {
    if (!window.confirm(`确定删除“${item.label}”吗？`)) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const next = await deleteDictionaryItem(session.householdId, item.id);
      onConfigChange(next);
      setMessage("字典已删除");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(false);
    }
  }

  async function createItem(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!newLabel.trim()) {
      setError("请填写字典名称");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const next = await addDictionaryItem(session.householdId, {
        kind: newKind,
        label: newLabel.trim(),
        sortOrder: newSortOrder,
      });
      onConfigChange(next);
      setNewLabel("");
      setNewSortOrder(0);
      setMessage("字典已添加");
    } catch (cause) {
      showError(cause);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <p className="eyebrow">家庭设置</p>
          <h1>记录配置</h1>
          <p className="muted-text">配置会保存在服务端，家庭成员使用同一套默认值。</p>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="record-settings-title">
        <div className="section-heading">
          <div>
            <h2 id="record-settings-title">记录规则</h2>
            <p>喂养输入步进和时间线聚合窗口都可以调整。</p>
          </div>
        </div>
        <div className="form-grid settings-grid">
          <NumberSetting label="ml 步进" max={100} min={1} value={mlStep} onChange={setMlStep} />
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
            className="primary-button"
            disabled={saving}
            onClick={() => void saveConfig()}
            type="button"
          >
            <span aria-hidden="true" className="i-lucide-save" />
            保存配置
          </Button>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="dictionary-title">
        <div className="section-heading">
          <div>
            <h2 id="dictionary-title">字典</h2>
            <p>统一维护选项、顺序和默认项；默认项只影响新建记录。</p>
          </div>
          <span className="muted-text">{allItems.length} 项</span>
        </div>

        <div className="dictionary-groups">
          {(Object.keys(dictionaryLabels) as DictionaryKind[]).map((kind) => (
            <section className="dictionary-group" key={kind} aria-labelledby={`dictionary-${kind}`}>
              <h3 id={`dictionary-${kind}`}>{dictionaryLabels[kind]}</h3>
              <div className="dictionary-list">
                {dictionaryItems(config, kind).map((item) => {
                  const draft = drafts[item.id] ?? { label: item.label, sortOrder: item.sortOrder };
                  return (
                    <div className="dictionary-row" key={item.id}>
                      <div className="dictionary-inputs">
                        <input
                          aria-label={`${item.label}名称`}
                          className="text-input"
                          value={draft.label}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [item.id]: { ...draft, label: event.target.value },
                            }))
                          }
                        />
                        <input
                          aria-label={`${item.label}顺序`}
                          className="text-input order-input"
                          min={0}
                          type="number"
                          value={draft.sortOrder}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [item.id]: { ...draft, sortOrder: Number(event.target.value) },
                            }))
                          }
                        />
                      </div>
                      <div className="dictionary-actions">
                        {item.isDefault && <span className="status-pill">默认</span>}
                        {!item.enabled && (
                          <span className="status-pill status-pill-muted">停用</span>
                        )}
                        <Button
                          aria-label={`保存${item.label}`}
                          className="icon-button"
                          disabled={saving}
                          onClick={() => void saveItem(item)}
                          type="button"
                        >
                          <span aria-hidden="true" className="i-lucide-save" />
                        </Button>
                        <Button
                          aria-label={`${item.label}${item.enabled ? "停用" : "启用"}`}
                          className="icon-button"
                          disabled={saving}
                          onClick={() => void toggleItem(item, "enabled")}
                          type="button"
                        >
                          <span
                            aria-hidden="true"
                            className={item.enabled ? "i-lucide-eye-off" : "i-lucide-eye"}
                          />
                        </Button>
                        {!item.isDefault && item.enabled && (
                          <Button
                            aria-label={`设${item.label}为默认`}
                            className="icon-button"
                            disabled={saving}
                            onClick={() => void toggleItem(item, "isDefault")}
                            type="button"
                          >
                            <span aria-hidden="true" className="i-lucide-star" />
                          </Button>
                        )}
                        <Button
                          aria-label={`删除${item.label}`}
                          className="icon-button danger-button"
                          disabled={saving}
                          onClick={() => void removeItem(item)}
                          type="button"
                        >
                          <span aria-hidden="true" className="i-lucide-trash-2" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <form className="dictionary-add-form" onSubmit={(event) => void createItem(event)}>
          <h3>添加字典项</h3>
          <select
            aria-label="字典类型"
            className="native-select"
            value={newKind}
            onChange={(event) => setNewKind(event.target.value as DictionaryKind)}
          >
            {(Object.keys(dictionaryLabels) as DictionaryKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {dictionaryLabels[kind]}
              </option>
            ))}
          </select>
          <input
            aria-label="字典名称"
            className="text-input"
            placeholder="名称"
            value={newLabel}
            onChange={(event) => setNewLabel(event.target.value)}
          />
          <input
            aria-label="显示顺序"
            className="text-input order-input"
            min={0}
            type="number"
            value={newSortOrder}
            onChange={(event) => setNewSortOrder(Number(event.target.value))}
          />
          <Button className="secondary-button" disabled={saving} type="submit">
            <span aria-hidden="true" className="i-lucide-plus" />
            添加
          </Button>
        </form>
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
    </div>
  );
}
