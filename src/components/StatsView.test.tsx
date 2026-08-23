// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Baby, Session } from "../types/app";
import StatsView from "./StatsView";

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

const baby: Baby = { id: "baby", name: "团团" };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("动态记录统计", () => {
  it("展示服务端返回的任意记录类型及数值字段", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          totals: [
            {
              typeKey: "sleep",
              name: "睡眠",
              count: 2,
              numericTotals: [{ fieldKey: "duration", name: "时长", unit: "分钟", total: 60 }],
            },
          ],
          stats: [
            {
              bucket: "2026-08-23",
              types: [
                {
                  typeKey: "sleep",
                  name: "睡眠",
                  count: 2,
                  numericTotals: [{ fieldKey: "duration", name: "时长", unit: "分钟", total: 60 }],
                },
              ],
            },
          ],
          recentTemperatures: [],
        }),
      ),
    );

    render(<StatsView baby={baby} session={session} />);

    expect(await screen.findAllByText("睡眠")).toHaveLength(2);
    expect(screen.getAllByText("时长 60 分钟")).toHaveLength(2);
    expect(screen.getByText("2 条")).toBeTruthy();
  });
});
