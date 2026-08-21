import { Button } from "@base-ui/react/button";
import { useEffect, useMemo, useState } from "react";
import { ApiError, fetchStats } from "../api";
import { formatDateTime, formatDay, formatTime } from "../domain/timeline";
import type { Baby, Session, StatsBucket, StatsResult } from "../types/app";

function totalOf(stats: StatsBucket[], key: keyof StatsBucket): number {
  return stats.reduce(
    (total, bucket) => total + (typeof bucket[key] === "number" ? bucket[key] : 0),
    0,
  );
}

function StatsCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="stats-card">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

function bucketLabel(bucket: string): string {
  if (bucket.includes("-W")) return bucket;
  return formatDay(bucket);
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
  const summary = useMemo(
    () => ({
      feedCount: totalOf(stats, "feedCount"),
      formulaMl: totalOf(stats, "formulaMl"),
      diaperCount: totalOf(stats, "diaperCount"),
      temperatureCount: totalOf(stats, "temperatureCount"),
    }),
    [stats],
  );

  return (
    <div className="page-stack">
      <section className="page-heading stats-heading">
        <div>
          <p className="eyebrow">照护统计</p>
          <h1>{baby.name}的记录概览</h1>
          <p className="muted-text">只统计有效记录，作废记录不会影响结果。</p>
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
          <section className="stats-grid" aria-label="统计摘要">
            <StatsCard detail="条有效记录" label="喂养" value={`${summary.feedCount}`} />
            <StatsCard detail="ml 奶粉" label="奶粉" value={`${summary.formulaMl}`} />
            <StatsCard detail="条记录" label="尿布" value={`${summary.diaperCount}`} />
            <StatsCard detail="次测量" label="体温" value={`${summary.temperatureCount}`} />
          </section>

          {stats.length === 0 ? (
            <div className="empty-state">
              <span aria-hidden="true" className="i-lucide-chart-no-axes-column empty-icon" />
              <strong>还没有可统计的记录</strong>
              <span>新增有效记录后，这里会显示趋势。</span>
            </div>
          ) : (
            <section className="settings-card" aria-labelledby="stats-table-title">
              <div className="section-heading">
                <div>
                  <h2 id="stats-table-title">分段明细</h2>
                  <p>每个时间段内的有效记录汇总。</p>
                </div>
              </div>
              <div className="stats-table-wrap">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th scope="col">时间</th>
                      <th scope="col">喂养</th>
                      <th scope="col">奶粉</th>
                      <th scope="col">尿布</th>
                      <th scope="col">体温</th>
                      <th scope="col">平均间隔</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map((bucket) => (
                      <tr key={bucket.bucket}>
                        <th scope="row">{bucketLabel(bucket.bucket)}</th>
                        <td>{bucket.feedCount}</td>
                        <td>{bucket.formulaMl} ml</td>
                        <td>{bucket.diaperCount}</td>
                        <td>{bucket.temperatureCount}</td>
                        <td>
                          {bucket.avgIntervalMinutes === null
                            ? "无"
                            : `${bucket.avgIntervalMinutes} 分钟`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {result && result.recentTemperatures.length > 0 && (
            <section className="settings-card" aria-labelledby="temperature-title">
              <div className="section-heading">
                <div>
                  <h2 id="temperature-title">近期体温</h2>
                  <p>最近 20 次有效体温记录。</p>
                </div>
              </div>
              <div className="temperature-list">
                {result.recentTemperatures.map((sample) => (
                  <div className="temperature-row" key={`${sample.occurredAt}-${sample.celsius}`}>
                    <time dateTime={sample.occurredAt}>
                      {formatDateTime(sample.occurredAt)} {formatTime(sample.occurredAt)}
                    </time>
                    <strong>{sample.celsius} °C</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
