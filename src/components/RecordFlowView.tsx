import AppPage from "./AppPage";
import RecordEditor from "./RecordEditor";
import { Box } from "@mui/material";
import type { Baby, RecordItem, RecordTypeDefinition, Session } from "../types/app";

export default function RecordFlowView({
  baby,
  recordTypes,
  session,
  onCancel,
  onSaved,
}: {
  baby: Baby;
  recordTypes: RecordTypeDefinition[];
  session: Session;
  onCancel: () => void;
  onSaved: (record: RecordItem) => void;
}) {
  return (
    <AppPage
      backLabel="记录"
      eyebrow={`当前宝宝 · ${baby.name}`}
      onBack={onCancel}
      title="新增记录"
    >
      <Box sx={{ maxWidth: 960, mx: "auto", width: "100%" }}>
        <RecordEditor
          babyId={baby.id}
          flow
          recordTypes={recordTypes}
          onCancel={onCancel}
          onSaved={onSaved}
          session={session}
        />
      </Box>
    </AppPage>
  );
}
