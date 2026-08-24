import type { RecordFieldDefinition, RecordItem, RecordTypeDefinition } from "../types/app";

const iconClasses: Record<string, string> = {
  baby: "i-lucide-baby",
  heart: "i-lucide-heart",
  milk: "i-lucide-milk",
  "glass-water": "i-lucide-glass-water",
  package: "i-lucide-package",
  thermometer: "i-lucide-thermometer",
  pill: "i-lucide-pill",
  sparkles: "i-lucide-sparkles",
  "notebook-pen": "i-lucide-notebook-pen",
};

const readOnlyLegacyTypeKeys = new Set(["feed", "special_event"]);

export function isReadOnlyLegacyRecordType(typeKey: string): boolean {
  return readOnlyLegacyTypeKeys.has(typeKey);
}

export function recordTypeIconClass(icon: string | undefined): string {
  return iconClasses[icon ?? ""] ?? iconClasses["notebook-pen"];
}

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
  record: Pick<RecordItem, "type" | "data" | "fieldValues" | "recordTypeSnapshot">,
  recordTypes: RecordTypeDefinition[],
): Array<{ key: string; label: string; value: string }> {
  const values = record.fieldValues ?? record.data;
  const definition = recordDefinitionForRecord(record, recordTypes);
  if (!definition) {
    return Object.entries(values)
      .filter(([key, value]) => key !== "note" && key !== "remark" && value !== "")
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
  record: Pick<RecordItem, "type" | "data" | "fieldValues" | "recordTypeSnapshot">,
  recordTypes: RecordTypeDefinition[],
): string {
  const entries = recordFieldEntries(record, recordTypes);
  return entries.length > 0
    ? entries.map((entry) => `${entry.label} ${entry.value}`).join(" · ")
    : "仅填写备注";
}
