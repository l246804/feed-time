import { Dialog } from "@base-ui/react/dialog";
import { Drawer } from "@base-ui/react/drawer";
import { Button } from "@base-ui/react/button";
import { useEffect, useMemo, useState } from "react";
import { ApiError, fetchRecordVersions, setRecordStatus } from "../api";
import { formatDay, formatTime } from "../domain/timeline";
import RecordEditor from "./RecordEditor";
import { recordSummary } from "./RecordTimeline";
import type {
  HouseholdConfig,
  RecordItem,
  RecordSnapshot,
  RecordType,
  RecordVersion,
  Session,
} from "../types/app";

const typeLabels: Record<RecordType, string> = {
  feed: "喂养",
  diaper: "尿布",
  temperature: "体温",
  special_event: "特殊事件",
};

const dataLabels: Record<string, string> = {
  breastMinutes: "亲喂（分钟）",
  bottleBreastMilkMl: "瓶喂母乳（ml）",
  formulaMl: "奶粉（ml）",
  waterMl: "喝水（ml）",
  solidCount: "辅食（次）",
  urineAmount: "小便量",
  stoolAmount: "大便量",
  stoolShape: "大便形状",
  stoolColor: "大便颜色",
  celsius: "体温（°C）",
  eventType: "事件类型",
  note: "备注",
};

const dictionaryKindByField = {
  urineAmount: "diaper_amount",
  stoolAmount: "diaper_amount",
  stoolShape: "diaper_shape",
  stoolColor: "diaper_color",
  eventType: "special_event",
} as const;

function formatDataValue(key: string, value: string | number, config: HouseholdConfig): string {
  const kind = dictionaryKindByField[key as keyof typeof dictionaryKindByField];
  if (kind) {
    const item = config.dictionaries[kind].find(
      (candidate) => candidate.itemKey === value || candidate.label === value,
    );
    if (item) return item.label;
  }
  if (key === "celsius") return `${value} °C`;
  if (key.endsWith("Ml")) return `${value} ml`;
  if (key === "breastMinutes") return `${value} 分钟`;
  if (key === "solidCount") return `${value} 次`;
  return String(value);
}

function snapshotAsRecord(record: RecordItem, snapshot: RecordSnapshot): RecordItem {
  return {
    ...record,
    type: snapshot.type,
    occurredAt: snapshot.occurredAt,
    data: snapshot.data,
  };
}

function DetailContent({
  record,
  snapshot,
  config,
}: {
  record: RecordItem;
  snapshot?: RecordSnapshot;
  config: HouseholdConfig;
}) {
  const data = snapshot?.data ?? record.data;
  const type = snapshot?.type ?? record.type;
  const occurredAt = snapshot?.occurredAt ?? record.occurredAt;
  const entries = Object.entries(data).filter(([key, value]) => key !== "note" && value !== "");
  const note = typeof data.note === "string" && data.note.trim() ? data.note : "无";

  return (
    <div className="detail-content">
      <div className="detail-summary-card">
        <div className="detail-summary-heading">
          <span className={`record-type-icon type-${type}`} aria-hidden="true">
            <span
              className={
                type === "feed"
                  ? "i-lucide-baby"
                  : type === "diaper"
                    ? "i-lucide-package"
                    : type === "temperature"
                      ? "i-lucide-thermometer"
                      : "i-lucide-sparkles"
              }
            />
          </span>
          <div>
            <strong>{typeLabels[type]}</strong>
            <time dateTime={occurredAt}>
              {formatDay(occurredAt.slice(0, 10))} {formatTime(occurredAt)}
            </time>
          </div>
          {record.status === "voided" && !snapshot && (
            <span className="status-pill status-pill-voided">作废</span>
          )}
        </div>
        <p className="detail-summary">
          {recordSummary(
            snapshotAsRecord(record, {
              id: "",
              recordId: record.id,
              version: snapshot?.version ?? record.version,
              type,
              occurredAt,
              data,
            }),
            config,
          )}
        </p>
      </div>

      <dl className="detail-fields">
        {entries.map(([key, value]) => (
          <div className="detail-field" key={key}>
            <dt>{dataLabels[key] ?? key}</dt>
            <dd>{formatDataValue(key, value, config)}</dd>
          </div>
        ))}
        <div className="detail-field">
          <dt>备注</dt>
          <dd>{note}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function RecordDetail({
  open,
  record,
  session,
  config,
  onOpenChange,
  onUpdated,
}: {
  open: boolean;
  record: RecordItem | null;
  session: Session;
  config: HouseholdConfig;
  onOpenChange: (open: boolean) => void;
  onUpdated: (record: RecordItem) => void;
}) {
  const [versions, setVersions] = useState<RecordVersion[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionsError, setVersionsError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [actionError, setActionError] = useState("");

  async function loadVersions(current: RecordItem): Promise<void> {
    setLoadingVersions(true);
    setVersionsError("");
    try {
      const nextVersions = await fetchRecordVersions(current.id, session.householdId);
      setVersions(nextVersions);
      setSelectedVersion(current.version);
    } catch (cause) {
      setVersionsError(cause instanceof ApiError ? cause.message : "版本加载失败");
    } finally {
      setLoadingVersions(false);
    }
  }

  useEffect(() => {
    if (!open || !record) return;
    void loadVersions(record);
  }, [open, record?.id, record?.version, session.householdId]);

  const selectedSnapshot = useMemo(() => {
    if (!record || selectedVersion === null || selectedVersion === record.version) return undefined;
    return versions.find((version) => version.snapshot.version === selectedVersion)?.snapshot;
  }, [record, selectedVersion, versions]);

  if (!record) return null;
  const currentRecord = record;

  const isCurrent = selectedVersion === null || selectedVersion === record.version;

  async function changeStatus(): Promise<void> {
    setStatusUpdating(true);
    setActionError("");
    try {
      const updated = await setRecordStatus({
        id: currentRecord.id,
        householdId: session.householdId,
        status: currentRecord.status === "voided" ? "active" : "voided",
        expectedVersion: currentRecord.version,
      });
      onUpdated(updated);
      setSelectedVersion(updated.version);
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "状态更新失败，请重试");
    } finally {
      setStatusUpdating(false);
    }
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Backdrop className="drawer-backdrop" />
        <Drawer.Viewport className="drawer-viewport">
          <Drawer.Popup className="drawer-popup detail-drawer">
            <Drawer.Content>
              <Drawer.Title className="sr-only">
                {typeLabels[currentRecord.type]}记录详情
              </Drawer.Title>
              <div className="drawer-heading">
                <div>
                  <p className="eyebrow">记录详情</p>
                  <h2>{typeLabels[currentRecord.type]}</h2>
                </div>
                <Drawer.Close className="icon-button" aria-label="关闭详情">
                  <span aria-hidden="true" className="i-lucide-x" />
                </Drawer.Close>
              </div>

              <div className="drawer-scroll-area">
                <DetailContent record={record} snapshot={selectedSnapshot} config={config} />

                <section className="version-section" aria-labelledby="version-title">
                  <div className="section-heading">
                    <div>
                      <h3 id="version-title">历史版本</h3>
                      <p>作废状态不会产生新版本。</p>
                    </div>
                    {loadingVersions && <span className="muted-text">加载中…</span>}
                  </div>
                  {versionsError && (
                    <p className="error-message" role="alert">
                      {versionsError}
                    </p>
                  )}
                  <div className="version-list">
                    {versions.map((version) => {
                      const versionRecord = snapshotAsRecord(currentRecord, version.snapshot);
                      const versionNote =
                        typeof version.snapshot.data.note === "string" &&
                        version.snapshot.data.note.trim()
                          ? version.snapshot.data.note
                          : "无";
                      return (
                        <Button
                          className={`version-row ${selectedVersion === version.snapshot.version ? "version-row-selected" : ""}`}
                          key={version.snapshot.version}
                          onClick={() => setSelectedVersion(version.snapshot.version)}
                          type="button"
                        >
                          <span className="version-row-primary">
                            <span>
                              <strong>v{version.snapshot.version}</strong>
                              <small>
                                {formatDay(version.snapshot.occurredAt.slice(0, 10))}{" "}
                                {formatTime(version.snapshot.occurredAt)}
                              </small>
                            </span>
                            <small>{recordSummary(versionRecord, config)}</small>
                            <small>备注：{versionNote}</small>
                          </span>
                          <span>
                            <small>{version.changedByNickname ?? "照护者"}</small>
                            {version.snapshot.version === record.version && <em>当前</em>}
                          </span>
                        </Button>
                      );
                    })}
                  </div>
                </section>
              </div>

              {actionError && (
                <p className="error-message detail-error" role="alert">
                  {actionError}
                </p>
              )}
              <div className="detail-actions">
                {isCurrent && (
                  <Button
                    className="secondary-button"
                    disabled={statusUpdating}
                    onClick={() => void changeStatus()}
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className={
                        currentRecord.status === "voided" ? "i-lucide-rotate-ccw" : "i-lucide-ban"
                      }
                    />
                    {statusUpdating
                      ? "处理中…"
                      : currentRecord.status === "voided"
                        ? "恢复有效"
                        : "作废"}
                  </Button>
                )}
                {currentRecord.status === "active" && (
                  <Button
                    className="primary-button"
                    onClick={() => setEditOpen(true)}
                    type="button"
                  >
                    <span aria-hidden="true" className="i-lucide-pencil" />
                    编辑
                  </Button>
                )}
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>

      <Dialog.Root open={editOpen} onOpenChange={setEditOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="dialog-backdrop" />
          <Dialog.Viewport className="dialog-viewport">
            <Dialog.Popup className="dialog-popup">
              <Dialog.Title className="sr-only">编辑记录</Dialog.Title>
              <Dialog.Close className="icon-button dialog-close" aria-label="取消编辑">
                <span aria-hidden="true" className="i-lucide-x" />
              </Dialog.Close>
              <RecordEditor
                key={`${record.id}-${selectedVersion ?? record.version}`}
                config={config}
                record={record}
                session={session}
                snapshot={selectedSnapshot}
                babyId={record.babyId}
                onCancel={() => setEditOpen(false)}
                onSaved={(saved) => {
                  onUpdated(saved);
                  setSelectedVersion(saved.version);
                  setEditOpen(false);
                  void loadVersions(saved);
                }}
              />
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </Drawer.Root>
  );
}
