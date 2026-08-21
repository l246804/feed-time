import { Button } from "@base-ui/react/button";
import { formatDay, formatTime, groupRecordsByDay, relativeDayLabel } from "../domain/timeline";
import type { HouseholdConfig, RecordItem, RecordType } from "../types/app";

const typeLabels: Record<RecordType, string> = {
  feed: "喂养",
  diaper: "尿布",
  temperature: "体温",
  special_event: "特殊事件",
};

function labelFor(
  config: HouseholdConfig,
  kind: "diaper_amount" | "diaper_shape" | "diaper_color" | "special_event",
  value: unknown,
): string {
  const found = config.dictionaries[kind].find(
    (item) => item.itemKey === value || item.label === value,
  );
  return found?.label ?? (typeof value === "string" ? value : "无");
}

export function recordSummary(record: RecordItem, config: HouseholdConfig): string {
  const data = record.data;
  if (record.type === "feed") {
    const parts = [
      typeof data.breastMinutes === "number" && data.breastMinutes > 0
        ? `亲喂 ${data.breastMinutes} 分钟`
        : "",
      typeof data.bottleBreastMilkMl === "number" && data.bottleBreastMilkMl > 0
        ? `瓶喂母乳 ${data.bottleBreastMilkMl} ml`
        : "",
      typeof data.formulaMl === "number" && data.formulaMl > 0 ? `奶粉 ${data.formulaMl} ml` : "",
      typeof data.waterMl === "number" && data.waterMl > 0 ? `喝水 ${data.waterMl} ml` : "",
      typeof data.solidCount === "number" && data.solidCount > 0
        ? `辅食 ${data.solidCount} 次`
        : "",
    ].filter(Boolean);
    return parts.join(" · ") || "未填写喂养成分";
  }
  if (record.type === "diaper") {
    const parts = [
      data.urineAmount ? `小便 ${labelFor(config, "diaper_amount", data.urineAmount)}` : "",
      data.stoolAmount ? `大便 ${labelFor(config, "diaper_amount", data.stoolAmount)}` : "",
      data.stoolShape ? labelFor(config, "diaper_shape", data.stoolShape) : "",
      data.stoolColor ? labelFor(config, "diaper_color", data.stoolColor) : "",
    ].filter(Boolean);
    return parts.join(" · ") || "未填写尿布信息";
  }
  if (record.type === "temperature") return `体温 ${data.celsius ?? "—"} °C`;
  const eventType = data.eventType ? labelFor(config, "special_event", data.eventType) : "特殊事件";
  return data.note ? `${eventType} · ${String(data.note)}` : eventType;
}

function noteFor(record: RecordItem): string {
  return typeof record.data.note === "string" && record.data.note.trim() ? record.data.note : "无";
}

export default function RecordTimeline({
  records,
  config,
  onSelect,
}: {
  records: RecordItem[];
  config: HouseholdConfig;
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
                    <span className={`record-type-icon type-${record.type}`} aria-hidden="true">
                      <span
                        className={
                          record.type === "feed"
                            ? "i-lucide-baby"
                            : record.type === "diaper"
                              ? "i-lucide-package"
                              : record.type === "temperature"
                                ? "i-lucide-thermometer"
                                : "i-lucide-sparkles"
                        }
                      />
                    </span>
                    <span className="record-row-main">
                      <span className="record-row-heading">
                        <strong>{typeLabels[record.type]}</strong>
                        <time dateTime={record.occurredAt}>{formatTime(record.occurredAt)}</time>
                        {record.status === "voided" && <em>作废</em>}
                      </span>
                      <span className="record-summary">{recordSummary(record, config)}</span>
                      <span className="record-note">备注：{noteFor(record)}</span>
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
