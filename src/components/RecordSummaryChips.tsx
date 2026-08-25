import PersonIcon from "@mui/icons-material/Person";
import { Chip, Stack } from "@mui/material";
import { recordFieldEntries } from "../domain/record-catalog";
import type { RecordItem } from "../types/app";

type SummaryRecord = Pick<RecordItem, "fieldValues" | "recordTypeSnapshot"> & {
  remark?: string | null;
};

export default function RecordSummaryChips({
  caregiverName,
  record,
  remark = record.remark,
}: {
  caregiverName?: string | null;
  record: SummaryRecord;
  remark?: string | null;
}) {
  const entries = recordFieldEntries(record);
  const remarkText = remark?.trim();

  return (
    <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
      {entries.length > 0 ? (
        entries.map((entry) => (
          <Chip
            color="primary"
            key={entry.key}
            label={`${entry.label} ${entry.value}`}
            size="small"
            variant="outlined"
          />
        ))
      ) : (
        <Chip label="暂无字段配置" size="small" variant="outlined" />
      )}
      {remarkText && <Chip label={`备注 ${remarkText}`} size="small" variant="outlined" />}
      {caregiverName && (
        <Chip
          icon={<PersonIcon fontSize="small" />}
          label={`记录人 ${caregiverName}`}
          size="small"
          variant="outlined"
        />
      )}
    </Stack>
  );
}
