import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";

let capturedQueryKey: unknown[] | null = null;

vi.mock("@tanstack/react-query", () => ({
  useQuery: (opts: { queryKey: unknown[] }) => {
    capturedQueryKey = opts.queryKey;
    return { data: undefined, isLoading: true, isError: false };
  },
}));

vi.mock("axios", () => ({
  default: { get: vi.fn() },
}));

import { useApiV2AvailableSlots } from "./useApiV2AvailableSlots";

const baseParams = {
  enabled: true,
  startTime: "2025-01-01T00:00:00.000Z",
  endTime: "2025-01-07T23:59:59.999Z",
  eventTypeId: 1,
};

describe("useApiV2AvailableSlots - query key completeness", () => {
  beforeEach(() => {
    capturedQueryKey = null;
  });

  it("includes all output-affecting parameters in the query key", () => {
    renderHook(() =>
      useApiV2AvailableSlots({
        ...baseParams,
        timeZone: "America/New_York",
        duration: 60,
        slotFormat: "range" as const,
        rrHostSubsetIds: [10, 20],
        rescheduleUid: "resched-123",
        orgSlug: "my-org",
        isTeamEvent: true,
        teamId: 5,
        usernameList: ["alice"],
        routedTeamMemberIds: [3],
        skipContactOwner: true,
        teamMemberEmail: "bob@example.com",
        embedConnectVersion: "2.0",
        eventTypeSlug: "30min",
      })
    );

    expect(capturedQueryKey).not.toBeNull();
    expect(capturedQueryKey).toContain("America/New_York");
    expect(capturedQueryKey).toContain(60);
    expect(capturedQueryKey).toContain("range");
    expect(capturedQueryKey).toContainEqual([10, 20]);
    expect(capturedQueryKey).toContain("resched-123");
    expect(capturedQueryKey).toContain("my-org");
  });

  it.each([
    ["timeZone", { timeZone: "Europe/London" }, { timeZone: "Asia/Tokyo" }],
    ["duration", { duration: 30 }, { duration: 60 }],
    ["slotFormat", { slotFormat: "time" as const }, { slotFormat: "range" as const }],
    ["rrHostSubsetIds", { rrHostSubsetIds: [1] }, { rrHostSubsetIds: [2] }],
    ["rescheduleUid", { rescheduleUid: "a" }, { rescheduleUid: "b" }],
    ["orgSlug", { orgSlug: "org-a" }, { orgSlug: "org-b" }],
  ])(
    "changing %s produces a different query key (no stale cache reuse)",
    (_paramName, overridesA, overridesB) => {
      renderHook(() => useApiV2AvailableSlots({ ...baseParams, ...overridesA }));
      const keyA = [...(capturedQueryKey ?? [])];

      capturedQueryKey = null;
      renderHook(() => useApiV2AvailableSlots({ ...baseParams, ...overridesB }));
      const keyB = [...(capturedQueryKey ?? [])];

      expect(JSON.stringify(keyA)).not.toEqual(JSON.stringify(keyB));
    }
  );
});
