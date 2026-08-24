// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import RecordDetail from "./RecordDetail";
import type { RecordItem, RecordTypeDefinition, Session } from "../types/app";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const session: Session = {
  householdId: "household",
  householdName: "团团家",
  inviteCode: "ABC123",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  sessionToken: "session-token",
};

const currentRecord: RecordItem = {
  id: "record",
  householdId: "household",
  babyId: "baby",
  caregiverId: "caregiver",
  caregiverNickname: "妈妈",
  type: "feed",
  occurredAt: "2026-08-21T08:00:00.000Z",
  data: { formulaMl: 30, note: "当前备注" },
  status: "active",
  version: 2,
  updatedAt: "2026-08-21T08:00:00.000Z",
};

const recordTypes: RecordTypeDefinition[] = [
  {
    id: "feed",
    typeKey: "feed",
    name: "喂养",
    icon: "baby",
    sortOrder: 0,
    enabled: false,
    fields: [
      {
        id: "formula",
        fieldKey: "formulaMl",
        name: "奶粉",
        kind: "number",
        required: false,
        unit: "ml",
        step: 5,
        sortOrder: 0,
        enabled: true,
        options: [],
      },
    ],
  },
];

describe("记录详情", () => {
  it("显示当前和历史版本中的备注", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          versions: [
            {
              snapshot: {
                id: "revision-2",
                recordId: "record",
                version: 2,
                type: "feed",
                occurredAt: currentRecord.occurredAt,
                data: currentRecord.data,
              },
              changedBy: "caregiver",
              changedByNickname: "妈妈",
              changedAt: currentRecord.updatedAt,
            },
            {
              snapshot: {
                id: "revision-1",
                recordId: "record",
                version: 1,
                type: "feed",
                occurredAt: "2026-08-21T07:55:00.000Z",
                data: { formulaMl: 25, note: "旧备注" },
              },
              changedBy: "caregiver",
              changedByNickname: "妈妈",
              changedAt: "2026-08-21T07:55:00.000Z",
            },
          ],
        }),
      ),
    );

    render(
      <RecordDetail
        onBack={vi.fn()}
        onEdit={vi.fn()}
        onUpdated={vi.fn()}
        record={currentRecord}
        recordTypes={recordTypes}
        session={session}
      />,
    );

    expect(screen.getByText("当前备注")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: /v1/ })).toBeTruthy());
    expect(screen.getByRole("button", { name: /v1.*备注：旧备注/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /v1/ }));
    expect(screen.getByText("旧备注")).toBeTruthy();
  });
});
