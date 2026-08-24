import type { RecordFieldDefinition, RecordItem, RecordTypeDefinition } from "../types/app";

export function findRecordType(
  recordTypes: RecordTypeDefinition[],
  typeKey: string,
): RecordTypeDefinition | undefined {
  return recordTypes.find((definition) => definition.typeKey === typeKey);
}

export function recordTypeName(recordTypes: RecordTypeDefinition[], typeKey: string): string {
  return findRecordType(recordTypes, typeKey)?.name ?? "历史记录";
}

export function recordDefinitionForRecord(
  record: Pick<RecordItem, "type" | "recordTypeSnapshot">,
  recordTypes: RecordTypeDefinition[],
): RecordTypeDefinition | undefined {
  return record.recordTypeSnapshot ?? findRecordType(recordTypes, record.type);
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
  record: Pick<RecordItem, "type" | "fieldValues" | "recordTypeSnapshot">,
  recordTypes: RecordTypeDefinition[],
): Array<{ key: string; label: string; value: string }> {
  const values = record.fieldValues;
  const definition = recordDefinitionForRecord(record, recordTypes);
  if (!definition) {
    return Object.entries(values)
      .filter(([, value]) => value !== "")
      .map(([key, value]) => ({ key, label: key, value: String(value) }));
  }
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
  record: Pick<RecordItem, "type" | "fieldValues" | "recordTypeSnapshot">,
  recordTypes: RecordTypeDefinition[],
): string {
  const entries = recordFieldEntries(record, recordTypes);
  return entries.length > 0
    ? entries.map((entry) => `${entry.label} ${entry.value}`).join(" · ")
    : "仅填写备注";
}
