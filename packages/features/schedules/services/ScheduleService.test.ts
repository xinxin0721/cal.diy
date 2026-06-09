import prismaMock from "@calcom/testing/lib/__mocks__/prismaMock";
import type { Schedule } from "@calcom/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ScheduleService } from "./ScheduleService";

vi.mock("@calcom/lib/hasEditPermissionForUser", () => ({
  hasEditPermissionForUserID: vi.fn(),
}));

const SCHEDULE_ID = 1;
const USER_ID = 10;

const mockUser = {
  id: USER_ID,
  defaultScheduleId: SCHEDULE_ID,
  timeZone: "America/New_York",
};

const mockUserSchedule = {
  id: SCHEDULE_ID,
  userId: USER_ID,
  name: "Working Hours",
};

function mockScheduleUpdateReturn(overrides: Record<string, unknown> = {}) {
  return {
    id: SCHEDULE_ID,
    userId: USER_ID,
    name: "Working Hours",
    timeZone: "America/New_York",
    availability: [],
    eventType: [],
    ...overrides,
  };
}

describe("ScheduleService", () => {
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ScheduleService(prismaMock);
    prismaMock.schedule.findUnique.mockResolvedValue(mockUserSchedule as unknown as Schedule);
  });

  describe("update - availability separation", () => {
    it("should only delete and recreate overrides when only dateOverrides is provided", async () => {
      const overrideStart = new Date("2026-07-01T09:00:00.000Z");
      const overrideEnd = new Date("2026-07-01T17:00:00.000Z");

      prismaMock.schedule.update.mockResolvedValue(
        mockScheduleUpdateReturn({
          availability: [{ days: [], startTime: overrideStart, endTime: overrideEnd, date: overrideStart }],
        }) as unknown as Schedule
      );

      await service.update({
        input: {
          scheduleId: SCHEDULE_ID,
          name: "Working Hours",
          dateOverrides: [{ start: overrideStart, end: overrideEnd }],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];

      expect(updateCall.data.availability).toBeDefined();
      expect(updateCall.data.availability.deleteMany).toEqual([
        { scheduleId: SCHEDULE_ID, date: { not: null } },
      ]);
      expect(updateCall.data.availability.createMany.data).toEqual([
        { date: overrideStart, startTime: overrideStart, endTime: overrideEnd, days: [] },
      ]);
    });

    it("should only delete and recreate weekly when only schedule is provided", async () => {
      const dayStart = new Date("2026-06-09T09:00:00.000Z");
      const dayEnd = new Date("2026-06-09T17:00:00.000Z");
      const weeklySchedule = [
        [],
        [{ start: dayStart, end: dayEnd }],
        [{ start: dayStart, end: dayEnd }],
        [{ start: dayStart, end: dayEnd }],
        [{ start: dayStart, end: dayEnd }],
        [{ start: dayStart, end: dayEnd }],
        [],
      ];

      prismaMock.schedule.update.mockResolvedValue(
        mockScheduleUpdateReturn({
          availability: [{ days: [1, 2, 3, 4, 5], startTime: dayStart, endTime: dayEnd }],
        }) as unknown as Schedule
      );

      await service.update({
        input: {
          scheduleId: SCHEDULE_ID,
          name: "Working Hours",
          schedule: weeklySchedule,
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];

      expect(updateCall.data.availability.deleteMany).toEqual([{ scheduleId: SCHEDULE_ID, date: null }]);
      expect(updateCall.data.availability.createMany.data).toEqual([
        { days: [1, 2, 3, 4, 5], startTime: dayStart, endTime: dayEnd },
      ]);
    });

    it("should delete and recreate both when schedule and dateOverrides are provided", async () => {
      const dayStart = new Date("2026-06-09T09:00:00.000Z");
      const dayEnd = new Date("2026-06-09T17:00:00.000Z");
      const overrideStart = new Date("2026-07-01T10:00:00.000Z");
      const overrideEnd = new Date("2026-07-01T14:00:00.000Z");

      const weeklySchedule = [
        [],
        [{ start: dayStart, end: dayEnd }],
        [],
        [],
        [],
        [],
        [],
      ];

      prismaMock.schedule.update.mockResolvedValue(
        mockScheduleUpdateReturn() as unknown as Schedule
      );

      await service.update({
        input: {
          scheduleId: SCHEDULE_ID,
          name: "Working Hours",
          schedule: weeklySchedule,
          dateOverrides: [{ start: overrideStart, end: overrideEnd }],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];

      expect(updateCall.data.availability.deleteMany).toEqual([
        { scheduleId: SCHEDULE_ID, date: null },
        { scheduleId: SCHEDULE_ID, date: { not: null } },
      ]);

      expect(updateCall.data.availability.createMany.data).toHaveLength(2);
      expect(updateCall.data.availability.createMany.data).toEqual([
        { days: [1], startTime: dayStart, endTime: dayEnd },
        { date: overrideStart, startTime: overrideStart, endTime: overrideEnd, days: [] },
      ]);
    });

    it("should clear all overrides when empty dateOverrides array is provided", async () => {
      prismaMock.schedule.update.mockResolvedValue(
        mockScheduleUpdateReturn() as unknown as Schedule
      );

      await service.update({
        input: {
          scheduleId: SCHEDULE_ID,
          name: "Working Hours",
          dateOverrides: [],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];

      expect(updateCall.data.availability.deleteMany).toEqual([
        { scheduleId: SCHEDULE_ID, date: { not: null } },
      ]);
      expect(updateCall.data.availability.createMany.data).toEqual([]);
    });

    it("should not touch availability when neither schedule nor dateOverrides is provided", async () => {
      prismaMock.schedule.update.mockResolvedValue(
        mockScheduleUpdateReturn() as unknown as Schedule
      );

      await service.update({
        input: {
          scheduleId: SCHEDULE_ID,
          name: "Updated Name",
          timeZone: "Europe/London",
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];

      expect(updateCall.data.availability).toBeUndefined();
      expect(updateCall.data.name).toBe("Updated Name");
      expect(updateCall.data.timeZone).toBe("Europe/London");
    });

    it("should return early without updating when only isDefault is set", async () => {
      prismaMock.user.update.mockResolvedValue({ id: USER_ID, defaultScheduleId: SCHEDULE_ID } as any);

      const result = await service.update({
        input: {
          scheduleId: SCHEDULE_ID,
          isDefault: true,
        },
        user: mockUser,
      });

      expect(prismaMock.schedule.update).not.toHaveBeenCalled();
      expect(result.isDefault).toBe(true);
    });
  });
});
