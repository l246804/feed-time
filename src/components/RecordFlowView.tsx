import AppPage from "./AppPage";
import RecordEditor from "./RecordEditor";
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
      className="record-flow-page"
      eyebrow={`当前宝宝 · ${baby.name}`}
      onBack={onCancel}
      title="新增记录"
    >
      <div className="app-page-content record-flow-content">
        <RecordEditor
          babyId={baby.id}
          flow
          recordTypes={recordTypes}
          onCancel={onCancel}
          onSaved={onSaved}
          session={session}
        />
      </div>
    </AppPage>
  );
}
