import prismaMock from "@calcom/testing/lib/__mocks__/prismaMock";
import type { Schedule } from "@calcom/prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@calcom/lib/hasEditPermissionForUser", () => ({
  hasEditPermissionForUserID: vi.fn().mockResolvedValue(false),
}));

import { ScheduleService } from "./ScheduleService";

const mockUser = {
  id: 1,
  defaultScheduleId: 10,
  timeZone: "America/New_York",
};

const mockSchedule: Partial<Schedule> = {
  id: 10,
  userId: 1,
  name: "Working Hours",
  timeZone: "America/New_York",
};

function makeTime(h: number, m: number = 0) {
  return new Date(new Date().setUTCHours(h, m, 0, 0));
}

describe("ScheduleService.update", () => {
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ScheduleService(prismaMock);
    prismaMock.schedule.findUnique.mockResolvedValue(mockSchedule as Schedule);
  });

  describe("authorization", () => {
    it("should throw 401 if schedule does not exist", async () => {
      prismaMock.schedule.findUnique.mockResolvedValue(null);

      await expect(
        service.update({
          input: { scheduleId: 999, name: "Test" },
          user: mockUser,
        })
      ).rejects.toThrow("Unauthorized");
    });

    it("should allow update when user owns the schedule", async () => {
      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        availability: [],
        eventType: [],
      });

      await service.update({
        input: { scheduleId: 10, name: "Updated" },
        user: mockUser,
      });

      expect(prismaMock.schedule.update).toHaveBeenCalled();
    });
  });

  describe("early return for metadata-only updates", () => {
    it("should return early when no name, schedule, dateOverrides, or timeZone provided", async () => {
      const result = await service.update({
        input: { scheduleId: 10 },
        user: mockUser,
      });

      expect(prismaMock.schedule.update).not.toHaveBeenCalled();
      expect(result.isDefault).toBe(true);
    });

    it("should return early for isDefault-only toggle", async () => {
      prismaMock.user.update.mockResolvedValue({ defaultScheduleId: 10 });

      const result = await service.update({
        input: { scheduleId: 10, isDefault: true },
        user: { ...mockUser, defaultScheduleId: null },
      });

      expect(prismaMock.schedule.update).not.toHaveBeenCalled();
      expect(result.isDefault).toBe(true);
    });
  });

  describe("only date overrides update", () => {
    it("should only delete date overrides and preserve weekly availability", async () => {
      const overrideDate = new Date("2026-07-01T09:00:00Z");
      const overrideEnd = new Date("2026-07-01T12:00:00Z");

      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        availability: [
          { days: [1, 2, 3, 4, 5], startTime: makeTime(9), endTime: makeTime(17), date: null },
          { days: [], startTime: overrideDate, endTime: overrideEnd, date: overrideDate },
        ],
        eventType: [],
      });

      await service.update({
        input: {
          scheduleId: 10,
          name: "Working Hours",
          dateOverrides: [{ start: overrideDate, end: overrideEnd }],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];
      const availability = updateCall.data.availability;

      // Should only delete date-specific overrides (date: { not: null })
      expect(availability.deleteMany).toEqual([
        { scheduleId: 10, date: { not: null } },
      ]);

      // Should NOT contain a deleteMany for weekly availability
      const hasWeeklyDelete = (availability.deleteMany as object[]).some(
        (d: Record<string, unknown>) => d.date === null
      );
      expect(hasWeeklyDelete).toBe(false);

      // Should create the new override
      expect(availability.createMany.data).toHaveLength(1);
      expect(availability.createMany.data[0].date).toEqual(overrideDate);
    });

    it("should not duplicate overrides when only dateOverrides are provided", async () => {
      const overrideDate = new Date("2026-07-01T10:00:00Z");
      const overrideEnd = new Date("2026-07-01T14:00:00Z");

      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        availability: [],
        eventType: [],
      });

      await service.update({
        input: {
          scheduleId: 10,
          name: "Working Hours",
          dateOverrides: [{ start: overrideDate, end: overrideEnd }],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];
      const createData = updateCall.data.availability.createMany.data;

      // Should have exactly 1 entry, not 2 (the old bug duplicated overrides)
      expect(createData).toHaveLength(1);
    });
  });

  describe("only weekly schedule update", () => {
    it("should only delete weekly availability and preserve date overrides", async () => {
      const nineAm = makeTime(9);
      const fivePm = makeTime(17);

      const schedule = [
        [],                           // Sun
        [{ start: nineAm, end: fivePm }], // Mon
        [{ start: nineAm, end: fivePm }], // Tue
        [{ start: nineAm, end: fivePm }], // Wed
        [{ start: nineAm, end: fivePm }], // Thu
        [{ start: nineAm, end: fivePm }], // Fri
        [],                           // Sat
      ];

      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        availability: [
          { days: [1, 2, 3, 4, 5], startTime: nineAm, endTime: fivePm, date: null },
        ],
        eventType: [],
      });

      await service.update({
        input: { scheduleId: 10, name: "Working Hours", schedule },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];
      const availability = updateCall.data.availability;

      // Should only delete weekly availability (date: null)
      expect(availability.deleteMany).toEqual([
        { scheduleId: 10, date: null },
      ]);

      // Should create weekly availability, no overrides
      expect(availability.createMany.data.every((d: Record<string, unknown>) => d.date === undefined || d.date === null)).toBe(true);
    });
  });

  describe("both weekly schedule + date overrides update", () => {
    it("should delete both weekly and override availability", async () => {
      const nineAm = makeTime(9);
      const fivePm = makeTime(17);
      const overrideDate = new Date("2026-07-01T10:00:00Z");
      const overrideEnd = new Date("2026-07-01T14:00:00Z");

      const schedule = [
        [],
        [{ start: nineAm, end: fivePm }],
        [{ start: nineAm, end: fivePm }],
        [{ start: nineAm, end: fivePm }],
        [{ start: nineAm, end: fivePm }],
        [{ start: nineAm, end: fivePm }],
        [],
      ];

      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        availability: [],
        eventType: [],
      });

      await service.update({
        input: {
          scheduleId: 10,
          name: "Working Hours",
          schedule,
          dateOverrides: [{ start: overrideDate, end: overrideEnd }],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];
      const availability = updateCall.data.availability;

      // Should delete both weekly and overrides
      expect(availability.deleteMany).toEqual([
        { scheduleId: 10, date: null },
        { scheduleId: 10, date: { not: null } },
      ]);

      // Should create both weekly + override entries
      expect(availability.createMany.data.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("delete overrides (empty dateOverrides array)", () => {
    it("should delete all overrides when empty array is provided", async () => {
      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        availability: [
          { days: [1, 2, 3, 4, 5], startTime: makeTime(9), endTime: makeTime(17), date: null },
        ],
        eventType: [],
      });

      await service.update({
        input: {
          scheduleId: 10,
          name: "Working Hours",
          dateOverrides: [],
        },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];
      const availability = updateCall.data.availability;

      // Should delete date overrides
      expect(availability.deleteMany).toEqual([
        { scheduleId: 10, date: { not: null } },
      ]);

      // Should NOT delete weekly availability
      const hasWeeklyDelete = (availability.deleteMany as object[]).some(
        (d: Record<string, unknown>) => d.date === null
      );
      expect(hasWeeklyDelete).toBe(false);

      // Should not create any new entries (empty overrides, no schedule)
      expect(availability.createMany).toBeUndefined();
    });
  });

  describe("timeZone-only update", () => {
    it("should update timeZone without touching availability", async () => {
      prismaMock.schedule.update.mockResolvedValue({
        ...mockSchedule,
        timeZone: "Europe/London",
        availability: [],
        eventType: [],
      });

      await service.update({
        input: { scheduleId: 10, timeZone: "Europe/London" },
        user: mockUser,
      });

      const updateCall = prismaMock.schedule.update.mock.calls[0][0];
      expect(updateCall.data.timeZone).toBe("Europe/London");
      // Should NOT touch availability
      expect(updateCall.data.availability).toBeUndefined();
    });
  });
});
