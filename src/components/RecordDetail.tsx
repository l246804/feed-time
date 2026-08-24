import EditIcon from "@mui/icons-material/Edit";
import ReplayIcon from "@mui/icons-material/Replay";
import BlockIcon from "@mui/icons-material/Block";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { ApiError, fetchRecordVersions, setRecordStatus } from "../api";
import {
  findRecordType,
  recordDefinitionForRecord,
  recordFieldEntries,
  recordSummary,
  recordTypeName,
} from "../domain/record-catalog";
import { formatDateTime, formatTime } from "../domain/timeline";
import RecordTypeIcon from "./RecordTypeIcon";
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
    recordTime: snapshot.recordTime,
    remark: snapshot.remark,
    fieldValues: snapshot.fieldValues,
    recordTypeSnapshot: snapshot.recordTypeSnapshot,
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
  const displayedRecord = snapshot ? snapshotAsRecord(record, snapshot) : record;
  const definition = recordDefinitionForRecord(displayedRecord, recordTypes);
  const entries = recordFieldEntries(displayedRecord, recordTypes);
  return (
    <Stack spacing={2}>
      <Card sx={{ p: 2 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
          <RecordTypeIcon color="primary" fontSize="large" icon={definition?.icon} />
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6">
              {definition?.name ?? recordTypeName(recordTypes, displayedRecord.type)}
            </Typography>
            <Typography
              color="text.secondary"
              component="time"
              dateTime={displayedRecord.recordTime}
              variant="body2"
            >
              {formatDateTime(displayedRecord.recordTime)} {formatTime(displayedRecord.recordTime)}
            </Typography>
          </Box>
          {record.status === "voided" && !snapshot && <Chip color="warning" label="作废" />}
        </Stack>
        <Typography sx={{ mt: 2 }} variant="body1">
          {recordSummary(displayedRecord, recordTypes)}
        </Typography>
      </Card>
      <Card>
        <List>
          {entries.map((entry) => (
            <ListItemText
              key={entry.key}
              primary={entry.label}
              secondary={entry.value}
              sx={{ px: 2, py: 1 }}
            />
          ))}
          <ListItemText
            primary="备注"
            secondary={displayedRecord.remark || "无"}
            sx={{ px: 2, py: 1 }}
          />
        </List>
      </Card>
    </Stack>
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
  const [selectedVersion, setSelectedVersion] = useState(record.currentVersion);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionsError, setVersionsError] = useState("");
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    setLoadingVersions(true);
    setVersionsError("");
    void fetchRecordVersions(record.id, session.householdId)
      .then((next) => {
        if (active) {
          setVersions(next);
          setSelectedVersion(record.currentVersion);
        }
      })
      .catch((cause) => {
        if (active) setVersionsError(cause instanceof ApiError ? cause.message : "版本加载失败");
      })
      .finally(() => {
        if (active) setLoadingVersions(false);
      });
    return () => {
      active = false;
    };
  }, [record.id, record.currentVersion, session.householdId]);

  const selectedSnapshot = useMemo(
    () =>
      selectedVersion === record.currentVersion
        ? undefined
        : versions.find((version) => version.snapshot.version === selectedVersion)?.snapshot,
    [record.currentVersion, selectedVersion, versions],
  );
  const isCurrent = selectedVersion === record.currentVersion;

  async function changeStatus(): Promise<void> {
    setStatusUpdating(true);
    setActionError("");
    try {
      const updated = await setRecordStatus({
        id: record.id,
        householdId: session.householdId,
        status: record.status === "voided" ? "active" : "voided",
        expectedVersion: record.currentVersion,
      });
      onUpdated(updated);
      setSelectedVersion(updated.currentVersion);
    } catch (cause) {
      setActionError(cause instanceof ApiError ? cause.message : "状态更新失败，请重试");
    } finally {
      setStatusUpdating(false);
    }
  }

  const definition =
    recordDefinitionForRecord(record, recordTypes) ?? findRecordType(recordTypes, record.type);
  return (
    <AppPage
      backLabel="记录"
      footer={
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          {isCurrent && (
            <Button
              disabled={statusUpdating}
              onClick={() => void changeStatus()}
              startIcon={record.status === "voided" ? <ReplayIcon /> : <BlockIcon />}
            >
              {statusUpdating ? "处理中…" : record.status === "voided" ? "恢复有效" : "作废"}
            </Button>
          )}
          {record.status === "active" && (
            <Button
              onClick={() => onEdit(selectedSnapshot)}
              startIcon={<EditIcon />}
              variant="contained"
            >
              {selectedSnapshot ? "以此版本编辑" : "编辑"}
            </Button>
          )}
        </Stack>
      }
      eyebrow="记录详情"
      onBack={onBack}
      title={definition?.name ?? recordTypeName(recordTypes, record.type)}
    >
      <Stack spacing={3}>
        <DetailContent record={record} recordTypes={recordTypes} snapshot={selectedSnapshot} />
        <Box component="section" aria-labelledby="version-title">
          <Stack
            direction="row"
            sx={{ alignItems: "baseline", justifyContent: "space-between", mb: 1 }}
          >
            <Box>
              <Typography component="h2" id="version-title" variant="h6">
                历史版本
              </Typography>
              <Typography color="text.secondary" variant="body2">
                作废状态不会产生新版本。
              </Typography>
            </Box>
            {loadingVersions && <Typography color="text.secondary">加载中…</Typography>}
          </Stack>
          {versionsError && (
            <Alert severity="error" role="alert">
              {versionsError}
            </Alert>
          )}
          <Card>
            <List disablePadding>
              {versions.map((version, index) => {
                const versionRecord = snapshotAsRecord(record, version.snapshot);
                return (
                  <Box key={version.snapshot.version}>
                    {index > 0 && <Divider />}
                    <ListItemButton
                      selected={selectedVersion === version.snapshot.version}
                      onClick={() => setSelectedVersion(version.snapshot.version)}
                    >
                      <ListItemText
                        primary={`v${version.snapshot.version} · ${formatDateTime(version.snapshot.recordTime)} ${formatTime(version.snapshot.recordTime)}`}
                        secondary={`${recordSummary(versionRecord, recordTypes)} · 备注：${version.snapshot.remark || "无"} · ${version.changedByNickname ?? "照护者"}${version.snapshot.version === record.currentVersion ? " · 当前" : ""}`}
                      />
                    </ListItemButton>
                  </Box>
                );
              })}
            </List>
          </Card>
        </Box>
        {actionError && (
          <Alert severity="error" role="alert">
            {actionError}
          </Alert>
        )}
      </Stack>
    </AppPage>
  );
}
