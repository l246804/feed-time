import { Button } from "@base-ui/react/button";
import { useEffect, useState } from "react";
import { ApiError, fetchStats } from "../api";
import { formatDay } from "../domain/timeline";
import type { Baby, Session, StatsResult, StatsTypeTotal } from "../types/app";

function numericSummary(total: StatsTypeTotal): string {
  return total.numericTotals
    .map((field) => `${field.name} ${field.total}${field.unit ? ` ${field.unit}` : ""}`)
    .join(" · ");
}

function StatsCard({ total }: { total: StatsTypeTotal }) {
  const detail = numericSummary(total);
  return (
    <div className="stats-card">
      <span>{total.name}</span>
      <strong>{total.count}</strong>
      <small>{detail || "条有效记录"}</small>
    </div>
  );
}

function bucketLabel(bucket: string): string {
  if (bucket.includes("-W")) return bucket;
  return formatDay(bucket);
}

function bucketType(types: StatsTypeTotal[], typeKey: string): StatsTypeTotal | undefined {
  return types.find((total) => total.typeKey === typeKey);
}

export default function StatsView({ session, baby }: { session: Session; baby: Baby }) {
  const [granularity, setGranularity] = useState<"day" | "week">("day");
  const [result, setResult] = useState<StatsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchStats(session.householdId, baby.id, granularity)
      .then((next) => {
        if (active) setResult(next);
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof ApiError ? cause.message : "统计加载失败，请稍后重试");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [baby.id, granularity, session.householdId]);

  const stats = result?.stats ?? [];
  const totals = result?.totals ?? [];

  return (
    <div className="page-stack">
      <section className="page-heading stats-heading">
        <div>
          <p className="eyebrow">照护统计</p>
          <h1>{baby.name}的记录概览</h1>
          <p className="muted-text">自动统计每种有效记录及其中的数值字段。</p>
        </div>
        <div className="segmented-control" aria-label="统计粒度">
          <Button
            className={
              granularity === "day" ? "segment-button segment-button-active" : "segment-button"
            }
            onClick={() => setGranularity("day")}
            type="button"
          >
            按天
          </Button>
          <Button
            className={
              granularity === "week" ? "segment-button segment-button-active" : "segment-button"
            }
            onClick={() => setGranularity("week")}
            type="button"
          >
            按周
          </Button>
        </div>
      </section>

      {loading && <div className="loading-state">正在加载统计…</div>}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && (
        <>
          {totals.length === 0 ? (
            <div className="empty-state">
              <span aria-hidden="true" className="i-lucide-chart-no-axes-column empty-icon" />
              <strong>还没有可统计的记录</strong>
              <span>新增有效记录后，这里会显示自动汇总。</span>
            </div>
          ) : (
            <>
              <section className="stats-grid" aria-label="统计摘要">
                {totals.map((total) => (
                  <StatsCard key={total.typeKey} total={total} />
                ))}
              </section>

              <section className="settings-card" aria-labelledby="stats-table-title">
                <div className="section-heading">
                  <div>
                    <h2 id="stats-table-title">分段明细</h2>
                    <p>每个时间段内的记录次数与数值合计。</p>
                  </div>
                </div>
                <div className="stats-table-wrap">
                  <table className="stats-table dynamic-stats-table">
                    <thead>
                      <tr>
                        <th scope="col">时间</th>
                        {totals.map((total) => (
                          <th key={total.typeKey} scope="col">
                            {total.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {stats.map((bucket) => (
                        <tr key={bucket.bucket}>
                          <th scope="row">{bucketLabel(bucket.bucket)}</th>
                          {totals.map((total) => {
                            const current = bucketType(bucket.types, total.typeKey);
                            return (
                              <td key={total.typeKey}>
                                {current ? (
                                  <span className="stats-cell-value">
                                    <strong>{current.count} 条</strong>
                                    {numericSummary(current) && (
                                      <small>{numericSummary(current)}</small>
                                    )}
                                  </span>
                                ) : (
                                  "—"
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
