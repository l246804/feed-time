import type { RecordFieldDefinition, RecordItem, RecordTypeDefinition } from "../types/app";

export function recordDefinitionForRecord(
  record: Pick<RecordItem, "recordTypeSnapshot">,
): RecordTypeDefinition {
  return record.recordTypeSnapshot;
}

function formatFieldValue(field: RecordFieldDefinition, value: string | number): string {
  if (field.kind === "dictionary") {
    return (
      field.options.find((option) => option.optionKey === value || option.label === value)?.label ??
      String(value)
    );
  }
  return `${value}${field.unit ? ` ${field.unit}` : ""}`;
}

export function recordFieldEntries(
  record: Pick<RecordItem, "fieldValues" | "recordTypeSnapshot">,
): Array<{ key: string; label: string; value: string }> {
  const values = record.fieldValues;
  const definition = recordDefinitionForRecord(record);
  const fields = [...definition.fields].sort(
    (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
  );
  return fields.flatMap((field) => {
    const value = values[field.fieldKey];
    if (value === undefined || value === "") return [];
    return [{ key: field.fieldKey, label: field.name, value: formatFieldValue(field, value) }];
  });
}

export function recordSummary(
  record: Pick<RecordItem, "fieldValues" | "recordTypeSnapshot">,
): string {
  const entries = recordFieldEntries(record);
  return entries.length > 0
    ? entries.map((entry) => `${entry.label} ${entry.value}`).join(" · ")
    : "仅填写备注";
}
