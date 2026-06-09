import { describe, it, expect } from "vitest";

import { buildAvailableSlotsQueryKey, QUERY_KEY } from "./useApiV2AvailableSlots";

const BASE_PARAMS = {
  startTime: "2024-01-01T00:00:00.000Z",
  endTime: "2024-01-01T23:59:59.999Z",
  eventTypeId: 1,
  eventTypeSlug: "test-event",
  isTeamEvent: false,
  teamId: 100,
  usernameList: ["user1"],
  timeZone: "America/New_York",
  duration: 30,
  slotFormat: "time" as const,
  rrHostSubsetIds: [1, 2],
  rescheduleUid: "uid-original",
  orgSlug: "test-org",
  email: "test@example.com",
  routedTeamMemberIds: [10],
  skipContactOwner: false,
  teamMemberEmail: "team@example.com",
  embedConnectVersion: "v1",
};

const CACHE_SENSITIVE_PARAMS: [string, unknown, unknown][] = [
  ["startTime", "2024-01-01T00:00:00.000Z", "2024-02-01T00:00:00.000Z"],
  ["endTime", "2024-01-01T23:59:59.999Z", "2024-02-01T23:59:59.999Z"],
  ["eventTypeId", 1, 2],
  ["eventTypeSlug", "slug-a", "slug-b"],
  ["isTeamEvent", false, true],
  ["teamId", 100, 200],
  ["usernameList", ["user1"], ["user2"]],
  ["timeZone", "America/New_York", "Europe/London"],
  ["duration", 30, 60],
  ["slotFormat", "time", "range"],
  ["rrHostSubsetIds", [1, 2], [3, 4]],
  ["rescheduleUid", "uid-a", "uid-b"],
  ["orgSlug", "org-a", "org-b"],
  ["email", "a@test.com", "b@test.com"],
  ["routedTeamMemberIds", [10], [20]],
  ["skipContactOwner", false, true],
  ["teamMemberEmail", "a@team.com", "b@team.com"],
  ["embedConnectVersion", "v1", "v2"],
];

describe("buildAvailableSlotsQueryKey", () => {
  it("starts with QUERY_KEY constant", () => {
    const key = buildAvailableSlotsQueryKey(BASE_PARAMS);
    expect(key[0]).toBe(QUERY_KEY);
  });

  it.each(CACHE_SENSITIVE_PARAMS)(
    "produces different key when %s changes (%j → %j)",
    (param, valueA, valueB) => {
      const keyA = buildAvailableSlotsQueryKey({ ...BASE_PARAMS, [param]: valueA });
      const keyB = buildAvailableSlotsQueryKey({ ...BASE_PARAMS, [param]: valueB });
      expect(keyA).not.toEqual(keyB);
    }
  );

  it("returns a stable key for identical params", () => {
    const keyA = buildAvailableSlotsQueryKey(BASE_PARAMS);
    const keyB = buildAvailableSlotsQueryKey({ ...BASE_PARAMS });
    expect(keyA).toEqual(keyB);
  });
});
