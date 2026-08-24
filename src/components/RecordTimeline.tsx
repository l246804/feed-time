import { Button } from "@base-ui/react/button";
import {
  findRecordType,
  recordDefinitionForRecord,
  recordSummary,
  recordTypeIconClass,
  recordTypeName,
} from "../domain/record-catalog";
import {
  formatDay,
  formatTime,
  groupRecordsByDay,
  recordTimeOf,
  relativeDayLabel,
} from "../domain/timeline";
import type { HouseholdConfig, RecordItem, RecordTypeDefinition } from "../types/app";

export { recordSummary } from "../domain/record-catalog";

function noteFor(record: RecordItem): string | null {
  const value = record.remark ?? record.data.note;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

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
      <div className="empty-state">
        <span aria-hidden="true" className="i-lucide-calendar-days empty-icon" />
        <strong>还没有记录</strong>
        <span>新增一条记录后，会按发生日期显示在这里。</span>
      </div>
    );
  }

  return (
    <div className="timeline" aria-label="记录时间线">
      {days.map((day) => (
        <section className="day-card" key={day.day} aria-labelledby={`day-${day.day}`}>
          <div className="day-heading">
            <div>
              <h2 id={`day-${day.day}`}>{formatDay(day.day)}</h2>
              {relativeDayLabel(day.day) && (
                <span className="relative-tag">{relativeDayLabel(day.day)}</span>
              )}
            </div>
            <span className="day-count">
              {day.groups.reduce((total, group) => total + group.records.length, 0)} 条
            </span>
          </div>
          <div className="day-groups">
            {day.groups.map((group) => (
              <div className="record-group" key={group.startAt}>
                {group.records.length > 1 && (
                  <div className="group-label">同一时段 · {group.records.length} 条</div>
                )}
                {group.records.map((record) => (
                  <Button
                    className={`record-row ${record.status === "voided" ? "record-row-voided" : ""}`}
                    key={record.id}
                    onClick={() => onSelect(record)}
                    type="button"
                  >
                    <span className="record-type-icon" aria-hidden="true">
                      <span
                        className={recordTypeIconClass(
                          recordDefinitionForRecord(record, recordTypes)?.icon ??
                            findRecordType(recordTypes, record.type)?.icon,
                        )}
                      />
                    </span>
                    <span className="record-row-main">
                      <span className="record-row-heading">
                        <strong>
                          {recordDefinitionForRecord(record, recordTypes)?.name ??
                            recordTypeName(recordTypes, record.type)}
                        </strong>
                        <time dateTime={recordTimeOf(record)}>
                          {formatTime(recordTimeOf(record))}
                        </time>
                        {record.status === "voided" && <em>作废</em>}
                      </span>
                      <span className="record-summary">{recordSummary(record, recordTypes)}</span>
                      {noteFor(record) && (
                        <span className="record-note">备注：{noteFor(record)}</span>
                      )}
                      <span className="record-meta">
                        <span aria-hidden="true" className="i-lucide-user-round" />
                        {record.caregiverNickname ?? "未知照护者"}
                      </span>
                    </span>
                    <span aria-hidden="true" className="i-lucide-chevron-right row-arrow" />
                  </Button>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
