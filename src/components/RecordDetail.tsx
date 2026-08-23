import { Button } from "@base-ui/react/button";
import { useEffect, useMemo, useState } from "react";
import { ApiError, fetchRecordVersions, setRecordStatus } from "../api";
import {
  findRecordType,
  recordFieldEntries,
  recordSummary,
  recordTypeIconClass,
  recordTypeName,
} from "../domain/record-catalog";
import { formatDateTime, formatTime } from "../domain/timeline";
import type {
  RecordItem,
  RecordSnapshot,
  RecordTypeDefinition,
  RecordVersion,
  Session,
} from "../types/app";
import AppPage from "./AppPage";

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
  recordTypes,
}: {
  record: RecordItem;
  snapshot?: RecordSnapshot;
  recordTypes: RecordTypeDefinition[];
}) {
  const data = snapshot?.data ?? record.data;
  const type = snapshot?.type ?? record.type;
  const occurredAt = snapshot?.occurredAt ?? record.occurredAt;
  const displayedRecord = snapshotAsRecord(record, {
    id: "",
    recordId: record.id,
    version: snapshot?.version ?? record.version,
    type,
    occurredAt,
    data,
  });
  const entries = recordFieldEntries(displayedRecord, recordTypes);
  const note = typeof data.note === "string" && data.note.trim() ? data.note : "无";

  return (
    <div className="detail-content">
      <div className="detail-summary-card">
        <div className="detail-summary-heading">
          <span className="record-type-icon" aria-hidden="true">
            <span className={recordTypeIconClass(findRecordType(recordTypes, type)?.icon)} />
          </span>
          <div>
            <strong>{recordTypeName(recordTypes, type)}</strong>
            <time dateTime={occurredAt}>
              {formatDateTime(occurredAt)} {formatTime(occurredAt)}
            </time>
          </div>
          {record.status === "voided" && !snapshot && (
            <span className="status-pill status-pill-voided">作废</span>
          )}
        </div>
        <p className="detail-summary">{recordSummary(displayedRecord, recordTypes)}</p>
      </div>

      <dl className="detail-fields">
        {entries.map((entry) => (
          <div className="detail-field" key={entry.key}>
            <dt>{entry.label}</dt>
            <dd>{entry.value}</dd>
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
  record,
  session,
  recordTypes,
  onBack,
  onEdit,
  onUpdated,
}: {
  record: RecordItem;
  session: Session;
  recordTypes: RecordTypeDefinition[];
  onBack: () => void;
  onEdit: (snapshot?: RecordSnapshot) => void;
  onUpdated: (record: RecordItem) => void;
}) {
  const [versions, setVersions] = useState<RecordVersion[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<number>(record.version);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionsError, setVersionsError] = useState("");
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
    void loadVersions(record);
  }, [record.id, record.version, session.householdId]);

  const selectedSnapshot = useMemo(() => {
    if (selectedVersion === record.version) return undefined;
    return versions.find((version) => version.snapshot.version === selectedVersion)?.snapshot;
  }, [record.version, selectedVersion, versions]);
  const isCurrent = selectedVersion === record.version;

  async function changeStatus(): Promise<void> {
    setStatusUpdating(true);
    setActionError("");
    try {
      const updated = await setRecordStatus({
        id: record.id,
        householdId: session.householdId,
        status: record.status === "voided" ? "active" : "voided",
        expectedVersion: record.version,
      });
      onUpdated(updated);
      setSelectedVersion(updated.version);
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "状态更新失败，请重试");
    } finally {
      setStatusUpdating(false);
    }
  }

  const footer = (
    <div className="detail-actions app-page-actions">
      {isCurrent && (
        <Button
          className="secondary-button"
          disabled={statusUpdating}
          onClick={() => void changeStatus()}
          type="button"
        >
          <span
            aria-hidden="true"
            className={record.status === "voided" ? "i-lucide-rotate-ccw" : "i-lucide-ban"}
          />
          {statusUpdating ? "处理中…" : record.status === "voided" ? "恢复有效" : "作废"}
        </Button>
      )}
      {record.status === "active" && (
        <Button className="primary-button" onClick={() => onEdit(selectedSnapshot)} type="button">
          <span aria-hidden="true" className="i-lucide-pencil" />
          {selectedSnapshot ? "以此版本编辑" : "编辑"}
        </Button>
      )}
    </div>
  );

  return (
    <AppPage
      backLabel="记录"
      className="record-detail-page"
      eyebrow="记录详情"
      footer={footer}
      onBack={onBack}
      title={recordTypeName(recordTypes, record.type)}
    >
      <div className="app-page-content detail-page-content">
        <DetailContent record={record} recordTypes={recordTypes} snapshot={selectedSnapshot} />

        <section className="version-section" aria-labelledby="version-title">
          <div className="section-heading">
            <div>
              <h2 id="version-title">历史版本</h2>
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
              const versionRecord = snapshotAsRecord(record, version.snapshot);
              const versionNote =
                typeof version.snapshot.data.note === "string" && version.snapshot.data.note.trim()
                  ? version.snapshot.data.note
                  : "无";
              return (
                <Button
                  className={`version-row ${
                    selectedVersion === version.snapshot.version ? "version-row-selected" : ""
                  }`}
                  key={version.snapshot.version}
                  onClick={() => setSelectedVersion(version.snapshot.version)}
                  type="button"
                >
                  <span className="version-row-primary">
                    <span>
                      <strong>v{version.snapshot.version}</strong>
                      <small>
                        {formatDateTime(version.snapshot.occurredAt)}{" "}
                        {formatTime(version.snapshot.occurredAt)}
                      </small>
                    </span>
                    <small>{recordSummary(versionRecord, recordTypes)}</small>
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

        {actionError && (
          <p className="error-message detail-error" role="alert">
            {actionError}
          </p>
        )}
      </div>
    </AppPage>
  );
}
