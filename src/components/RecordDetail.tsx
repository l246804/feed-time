import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import BlockIcon from "@mui/icons-material/Block";
import EditIcon from "@mui/icons-material/Edit";
import ReplayIcon from "@mui/icons-material/Replay";
import {
  Box,
  Button,
  Card,
  CardHeader,
  Chip,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { ApiError, fetchRecordVersions, setRecordStatus } from "../api";
import { recordDefinitionForRecord, recordFieldEntries } from "../domain/record-catalog";
import { formatDateTime, formatTime } from "../domain/timeline";
import type { RecordItem, RecordSnapshot, RecordVersion, Session } from "../types/app";
import { useAppFeedback } from "./AppFeedback";
import AppPage from "./AppPage";
import RecordTypeIcon from "./RecordTypeIcon";
import RecordSummaryChips from "./RecordSummaryChips";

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
  onReturnCurrent,
  record,
  snapshot,
}: {
  onReturnCurrent?: () => void;
  record: RecordItem;
  snapshot?: RecordSnapshot;
}) {
  const displayedRecord = snapshot ? snapshotAsRecord(record, snapshot) : record;
  const latestDefinition = recordDefinitionForRecord(record);
  const displayedDefinition = recordDefinitionForRecord(displayedRecord);
  const entries = recordFieldEntries(displayedRecord);
  const displayedVersion = snapshot?.version ?? record.currentVersion;

  return (
    <Stack spacing={2}>
      <Card sx={record.status === "voided" ? { opacity: 0.6 } : undefined}>
        <CardHeader
          avatar={
            <RecordTypeIcon
              color={record.status === "voided" ? "disabled" : "primary"}
              fontSize="large"
              icon={latestDefinition.icon}
            />
          }
          subheader={
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography component="time" dateTime={record.recordTime} variant="body2">
                {formatDateTime(record.recordTime)} {formatTime(record.recordTime)}
              </Typography>
              <Chip color="primary" label={`当前版本 v${record.currentVersion}`} size="small" />
            </Stack>
          }
          title={latestDefinition.name}
        />
      </Card>
      <Card>
        <CardHeader
          action={
            snapshot && onReturnCurrent ? (
              <Button onClick={onReturnCurrent} size="small" variant="outlined">
                返回当前版本
              </Button>
            ) : undefined
          }
          title={snapshot ? `历史版本 v${displayedVersion}` : `当前版本 v${displayedVersion}`}
        />
        <List disablePadding>
          {entries.length > 0 ? (
            entries.map((entry) => (
              <ListItem divider key={entry.key}>
                <ListItemText primary={entry.label} secondary={entry.value} />
              </ListItem>
            ))
          ) : (
            <ListItem divider>
              <ListItemText primary="字段" secondary="暂无字段配置" />
            </ListItem>
          )}
          <ListItem>
            <ListItemText primary="备注" secondary={displayedRecord.remark || "无"} />
          </ListItem>
        </List>
        {displayedDefinition.name !== latestDefinition.name && (
          <Typography color="text.secondary" sx={{ px: 2, pb: 2 }} variant="body2">
            类型：{displayedDefinition.name}
          </Typography>
        )}
      </Card>
    </Stack>
  );
}

export default function RecordDetail({
  record,
  session,
  onBack,
  onEdit,
  onUpdated,
}: {
  record: RecordItem;
  session: Session;
  onBack: () => void;
  onEdit: (snapshot?: RecordSnapshot) => void;
  onUpdated: (record: RecordItem) => void;
}) {
  const { showSnackbar } = useAppFeedback();
  const [versions, setVersions] = useState<RecordVersion[]>([]);
  const [selectedVersion, setSelectedVersion] = useState(record.currentVersion);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingVersions(true);
    setVersions([]);
    setSelectedVersion(record.currentVersion);
    void fetchRecordVersions(record.id, session.householdId)
      .then((next) => {
        if (active) {
          setVersions(next);
          setSelectedVersion(record.currentVersion);
        }
      })
      .catch((cause) => {
        if (active) {
          showSnackbar(cause instanceof ApiError ? cause.message : "版本加载失败", "error");
        }
      })
      .finally(() => {
        if (active) setLoadingVersions(false);
      });
    return () => {
      active = false;
    };
  }, [record.currentVersion, record.id, session.householdId, showSnackbar]);

  const selectedSnapshot = useMemo(
    () => versions.find((version) => version.snapshot.version === selectedVersion)?.snapshot,
    [selectedVersion, versions],
  );
  const isCurrent = selectedVersion === record.currentVersion;

  async function changeStatus(): Promise<void> {
    setStatusUpdating(true);
    const nextStatus = record.status === "voided" ? "active" : "voided";
    try {
      const updated = await setRecordStatus({
        id: record.id,
        householdId: session.householdId,
        status: nextStatus,
        expectedVersion: record.currentVersion,
      });
      onUpdated(updated);
      setSelectedVersion(updated.currentVersion);
      showSnackbar(nextStatus === "voided" ? "记录已作废" : "记录已恢复", "success");
    } catch (cause) {
      showSnackbar(cause instanceof ApiError ? cause.message : "状态更新失败，请重试", "error");
    } finally {
      setStatusUpdating(false);
    }
  }

  return (
    <AppPage
      footer={
        <Stack
          direction={{ sm: "row", xs: "column" }}
          spacing={1}
          sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}
        >
          <Button onClick={onBack} startIcon={<ArrowBackIcon />} variant="outlined">
            返回
          </Button>
          <Stack direction="row" spacing={1} sx={{ alignSelf: { sm: "auto", xs: "flex-end" } }}>
            {isCurrent && (
              <Button
                color={record.status === "voided" ? "inherit" : "error"}
                disabled={statusUpdating}
                onClick={() => void changeStatus()}
                startIcon={record.status === "voided" ? <ReplayIcon /> : <BlockIcon />}
                variant="outlined"
              >
                {statusUpdating ? "处理中…" : record.status === "voided" ? "恢复" : "作废"}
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
        </Stack>
      }
      title="记录详情"
    >
      <Stack spacing={3}>
        <DetailContent
          onReturnCurrent={() => setSelectedVersion(record.currentVersion)}
          record={record}
          snapshot={selectedSnapshot}
        />
        {versions.length > 0 && (
          <Box component="section" aria-labelledby="version-title">
            <Stack
              direction="row"
              sx={{ alignItems: "baseline", justifyContent: "space-between", mb: 1 }}
            >
              <Box>
                <Typography component="h2" id="version-title" variant="h6">
                  历史版本
                </Typography>
              </Box>
              {loadingVersions && <Typography color="text.secondary">加载中…</Typography>}
            </Stack>
            <Card>
              <List disablePadding>
                {versions.map((version, index) => {
                  const versionRecord = snapshotAsRecord(record, version.snapshot);
                  return (
                    <ListItem
                      disablePadding
                      divider={index < versions.length - 1}
                      key={version.snapshot.version}
                    >
                      <ListItemButton
                        selected={selectedVersion === version.snapshot.version}
                        onClick={() => setSelectedVersion(version.snapshot.version)}
                      >
                        <ListItemText
                          disableTypography
                          primary={
                            <Stack
                              direction={{ sm: "row", xs: "column" }}
                              spacing={{ sm: 2, xs: 0.25 }}
                              sx={{
                                alignItems: { sm: "center", xs: "flex-start" },
                                width: "100%",
                              }}
                            >
                              <Typography sx={{ fontWeight: 600 }} variant="body2">
                                版本 v{version.snapshot.version}
                              </Typography>
                              <Typography
                                color="text.secondary"
                                component="time"
                                dateTime={version.snapshot.recordTime}
                                variant="body2"
                              >
                                {formatDateTime(version.snapshot.recordTime)}{" "}
                                {formatTime(version.snapshot.recordTime)}
                              </Typography>
                            </Stack>
                          }
                          secondary={
                            <RecordSummaryChips
                              caregiverName={version.changedByNickname ?? "照护者"}
                              record={versionRecord}
                            />
                          }
                        />
                      </ListItemButton>
                    </ListItem>
                  );
                })}
              </List>
            </Card>
          </Box>
        )}
      </Stack>
    </AppPage>
  );
}
