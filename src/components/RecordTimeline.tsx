import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import EventNoteIcon from "@mui/icons-material/EventNote";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  List,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  ListSubheader,
  Stack,
  Typography,
} from "@mui/material";
import { Fragment } from "react";
import { recordDefinitionForRecord } from "../domain/record-catalog";
import {
  formatDay,
  formatTime,
  groupRecordsByDay,
  recordTimeOf,
  relativeDayLabel,
} from "../domain/timeline";
import RecordTypeIcon from "./RecordTypeIcon";
import RecordSummaryChips from "./RecordSummaryChips";
import type { HouseholdConfig, RecordItem } from "../types/app";

export default function RecordTimeline({
  records,
  config,
  onSelect,
  loadMore,
}: {
  records: RecordItem[];
  config: HouseholdConfig;
  onSelect: (record: RecordItem) => void;
  loadMore?: { hasMore: boolean; loading: boolean; onLoadMore: () => void };
}) {
  const days = groupRecordsByDay(records, config.groupWindowMinutes);
  if (days.length === 0) {
    return (
      <Card>
        <CardContent sx={{ textAlign: "center" }}>
          <EventNoteIcon color="disabled" sx={{ fontSize: 48 }} />
          <Typography variant="h6">还没有记录</Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Stack aria-label="记录时间线" spacing={3}>
      {days.map((day) => (
        <Card component="section" key={day.day}>
          <CardHeader
            action={
              <Typography color="text.secondary" variant="body2">
                {day.groups.reduce((total, group) => total + group.records.length, 0)} 条
              </Typography>
            }
            subheader={relativeDayLabel(day.day) ?? undefined}
            title={
              <Typography component="h2" id={`day-${day.day}`} variant="h6">
                {formatDay(day.day)}
              </Typography>
            }
          />
          <List disablePadding>
            {day.groups.map((group) => (
              <Fragment key={group.startAt}>
                {group.records.length > 1 && (
                  <ListSubheader disableSticky>同一时段（{group.records.length} 条）</ListSubheader>
                )}
                {group.records.map((record) => {
                  const definition = recordDefinitionForRecord(record);
                  return (
                    <ListItem disablePadding divider key={record.id}>
                      <ListItemButton
                        aria-label={`${definition.name} ${formatTime(recordTimeOf(record))}${record.remark ? ` ${record.remark}` : ""}`}
                        onClick={() => onSelect(record)}
                        sx={record.status === "voided" ? { opacity: 0.6 } : undefined}
                      >
                        <ListItemAvatar>
                          <RecordTypeIcon
                            color={record.status === "voided" ? "disabled" : "primary"}
                            icon={definition.icon}
                          />
                        </ListItemAvatar>
                        <ListItemText
                          disableTypography
                          primary={
                            <Stack
                              direction="row"
                              spacing={1}
                              sx={{
                                alignItems: "center",
                                justifyContent: "space-between",
                                minWidth: 0,
                              }}
                            >
                              <Typography
                                sx={{
                                  minWidth: 0,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                                variant="subtitle1"
                              >
                                {definition.name}
                              </Typography>
                              <Typography
                                color="text.secondary"
                                component="time"
                                dateTime={recordTimeOf(record)}
                                sx={{ flexShrink: 0 }}
                                variant="body2"
                              >
                                {formatTime(recordTimeOf(record))}
                              </Typography>
                            </Stack>
                          }
                          secondary={
                            <RecordSummaryChips
                              caregiverName={record.caregiverNickname ?? "未知照护者"}
                              record={record}
                            />
                          }
                        />
                        <ChevronRightIcon color="action" />
                      </ListItemButton>
                    </ListItem>
                  );
                })}
              </Fragment>
            ))}
          </List>
        </Card>
      ))}
      {loadMore?.hasMore && (
        <Stack sx={{ alignItems: "center" }}>
          <Button loading={loadMore.loading} onClick={loadMore.onLoadMore} variant="outlined">
            加载更早的记录
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
