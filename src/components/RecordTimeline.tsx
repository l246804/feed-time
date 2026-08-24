import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import EventNoteIcon from "@mui/icons-material/EventNote";
import PersonIcon from "@mui/icons-material/Person";
import {
  Box,
  ButtonBase,
  Card,
  Chip,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import {
  findRecordType,
  recordDefinitionForRecord,
  recordSummary,
  recordTypeName,
} from "../domain/record-catalog";
import {
  formatDay,
  formatTime,
  groupRecordsByDay,
  recordTimeOf,
  relativeDayLabel,
} from "../domain/timeline";
import RecordTypeIcon from "./RecordTypeIcon";
import type { HouseholdConfig, RecordItem, RecordTypeDefinition } from "../types/app";

export { recordSummary } from "../domain/record-catalog";

export default function RecordTimeline({
  records,
  config,
  recordTypes,
  onSelect,
}: {
  records: RecordItem[];
  config: HouseholdConfig;
  recordTypes: RecordTypeDefinition[];
  onSelect: (record: RecordItem) => void;
}) {
  const days = groupRecordsByDay(records, config.groupWindowMinutes);
  if (days.length === 0) {
    return (
      <Card sx={{ p: 5, textAlign: "center" }}>
        <EventNoteIcon color="disabled" sx={{ fontSize: 48 }} />
        <Typography sx={{ mt: 1 }} variant="h6">
          还没有记录
        </Typography>
        <Typography color="text.secondary">新增一条记录后，会按发生日期显示在这里。</Typography>
      </Card>
    );
  }

  return (
    <Stack aria-label="记录时间线" spacing={3}>
      {days.map((day) => (
        <Card component="section" key={day.day}>
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "space-between", p: 2 }}
          >
            <Box>
              <Typography component="h2" id={`day-${day.day}`} variant="h6">
                {formatDay(day.day)}
              </Typography>
              {relativeDayLabel(day.day) && (
                <Chip label={relativeDayLabel(day.day)} size="small" sx={{ mt: 0.5 }} />
              )}
            </Box>
            <Typography color="text.secondary" variant="body2">
              {day.groups.reduce((total, group) => total + group.records.length, 0)} 条
            </Typography>
          </Stack>
          <List disablePadding>
            {day.groups.map((group) => (
              <Box key={group.startAt}>
                {group.records.length > 1 && (
                  <Typography color="text.secondary" sx={{ px: 2, py: 1 }} variant="caption">
                    同一时段 · {group.records.length} 条
                  </Typography>
                )}
                {group.records.map((record) => {
                  const definition = recordDefinitionForRecord(record, recordTypes);
                  const fallback = findRecordType(recordTypes, record.type);
                  return (
                    <ListItem disablePadding key={record.id}>
                      <ButtonBase
                        aria-label={`${definition?.name ?? recordTypeName(recordTypes, record.type)} ${formatTime(recordTimeOf(record))}${record.remark ? ` · ${record.remark}` : ""}`}
                        onClick={() => onSelect(record)}
                        sx={{
                          alignItems: "center",
                          borderTop: 1,
                          borderColor: "divider",
                          display: "flex",
                          justifyContent: "flex-start",
                          opacity: record.status === "voided" ? 0.62 : 1,
                          p: 2,
                          textAlign: "left",
                          width: "100%",
                        }}
                      >
                        <ListItemAvatar sx={{ minWidth: 48 }}>
                          <RecordTypeIcon
                            color="primary"
                            icon={definition?.icon ?? fallback?.icon}
                          />
                        </ListItemAvatar>
                        <ListItemText
                          disableTypography
                          primary={
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                              <Typography variant="subtitle1">
                                {definition?.name ?? recordTypeName(recordTypes, record.type)}
                              </Typography>
                              <Typography
                                color="text.secondary"
                                component="time"
                                dateTime={recordTimeOf(record)}
                                variant="body2"
                              >
                                {formatTime(recordTimeOf(record))}
                              </Typography>
                              {record.status === "voided" && (
                                <Chip color="warning" label="作废" size="small" />
                              )}
                            </Stack>
                          }
                          secondary={
                            <Box
                              component="span"
                              sx={{ display: "flex", flexDirection: "column", mt: 0.5, gap: 0.5 }}
                            >
                              <Typography component="span" variant="body2">
                                {recordSummary(record, recordTypes)}
                              </Typography>
                              {record.remark && (
                                <Typography component="span" variant="body2">
                                  备注：{record.remark}
                                </Typography>
                              )}
                              <Box
                                color="text.secondary"
                                component="span"
                                sx={{ display: "flex", gap: 0.5, typography: "caption" }}
                              >
                                <PersonIcon fontSize="inherit" />{" "}
                                {record.caregiverNickname ?? "未知照护者"}
                              </Box>
                            </Box>
                          }
                        />
                        <ChevronRightIcon color="action" />
                      </ButtonBase>
                    </ListItem>
                  );
                })}
              </Box>
            ))}
          </List>
        </Card>
      ))}
    </Stack>
  );
}
