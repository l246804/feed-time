import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import EventNoteIcon from "@mui/icons-material/EventNote";
import {
  Card,
  Dialog,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import type { Baby, RecordItem, RecordTypeDefinition, Session } from "../types/app";
import RecordEditor from "./RecordEditor";
import RecordTypeIcon from "./RecordTypeIcon";

export default function RecordFlowView({
  baby,
  recordTypes,
  session,
  onSaved,
}: {
  baby: Baby;
  recordTypes: RecordTypeDefinition[];
  session: Session;
  onSaved: (record: RecordItem) => void;
}) {
  const [selectedType, setSelectedType] = useState<RecordTypeDefinition | null>(null);
  const availableTypes = useMemo(
    () =>
      recordTypes
        .filter((recordType) => recordType.enabled)
        .sort(
          (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
        ),
    [recordTypes],
  );

  return (
    <Stack spacing={3}>
      {availableTypes.length === 0 ? (
        <Card sx={{ p: 5, textAlign: "center" }}>
          <EventNoteIcon color="disabled" sx={{ fontSize: 48 }} />
          <Typography sx={{ mt: 1 }} variant="h6">
            暂无记录类型
          </Typography>
        </Card>
      ) : (
        <Card>
          <List disablePadding>
            {availableTypes.map((recordType) => (
              <ListItemButton
                aria-label={recordType.name}
                key={recordType.id}
                onClick={() => setSelectedType(recordType)}
              >
                <ListItemIcon>
                  <RecordTypeIcon color="primary" icon={recordType.icon} />
                </ListItemIcon>
                <ListItemText
                  primary={recordType.name}
                  secondary={
                    recordType.fields.length > 0
                      ? `${recordType.fields.length} 个字段`
                      : "暂无字段配置"
                  }
                />
                <ChevronRightIcon color="action" />
              </ListItemButton>
            ))}
          </List>
        </Card>
      )}

      <Dialog
        fullWidth
        maxWidth="sm"
        onClose={() => setSelectedType(null)}
        open={selectedType !== null}
      >
        <DialogTitle>新增{selectedType?.name ?? "记录"}记录</DialogTitle>
        <DialogContent dividers>
          {selectedType && (
            <RecordEditor
              babyId={baby.id}
              initialType={selectedType.typeKey}
              onCancel={() => setSelectedType(null)}
              onSaved={onSaved}
              recordTypes={recordTypes}
              session={session}
              showHeader={false}
              typeLocked
            />
          )}
        </DialogContent>
      </Dialog>
    </Stack>
  );
}
