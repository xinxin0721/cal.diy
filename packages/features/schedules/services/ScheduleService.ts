import { getAvailabilityFromSchedule } from "@calcom/lib/availability";
import { timeZoneSchema } from "@calcom/lib/dayjs/timeZone.schema";
import { hasEditPermissionForUserID } from "@calcom/lib/hasEditPermissionForUser";
import { HttpError } from "@calcom/lib/http-error";
import { transformScheduleToAvailabilityForAtom } from "@calcom/lib/schedules/transformers/for-atom";
import type { PrismaClient } from "@calcom/prisma";
import { z } from "zod";
import type { UserFromSession } from "@calcom/features/auth/lib/userFromSessionUtils";
import { ScheduleRepository } from "../repositories/ScheduleRepository";

export const ZUpdateInputSchema = z.object({
  scheduleId: z.number(),
  timeZone: timeZoneSchema.optional(),
  name: z.string().trim().min(1, "Schedule name cannot be empty").optional(),
  isDefault: z.boolean().optional(),
  schedule: z
    .array(
      z.array(
        z.object({
          start: z.date(),
          end: z.date(),
        })
      )
    )
    .optional(),
  dateOverrides: z
    .array(
      z.object({
        start: z.date(),
        end: z.date(),
      })
    )
    .optional(),
});

export type TUpdateInputSchema = z.infer<typeof ZUpdateInputSchema>;

interface IUpdateScheduleOptions {
  input: TUpdateInputSchema;
  user: Pick<NonNullable<UserFromSession>, "id" | "defaultScheduleId" | "timeZone">;
}

export type UpdateScheduleResponse = Awaited<ReturnType<ScheduleService["update"]>>;

export class ScheduleService {
  constructor(private prisma: PrismaClient) {}

  async update({ input, user }: IUpdateScheduleOptions) {
    const hasScheduleUpdate = input.schedule !== undefined;
    const hasDateOverridesUpdate = input.dateOverrides !== undefined;

    // Build weekly availability only when schedule is provided
    const weeklyAvailability = hasScheduleUpdate
      ? getAvailabilityFromSchedule(input.schedule!)
      : [];

    // Build date override availability only when dateOverrides are provided
    const dateOverrideAvailability = hasDateOverridesUpdate
      ? (input.dateOverrides || []).map((dateOverride) => ({
          startTime: dateOverride.start,
          endTime: dateOverride.end,
          date: dateOverride.start,
          days: [] as number[],
        }))
      : [];

    // Not able to update the schedule with userId where clause, so fetch schedule separately and then validate
    // Bug: https://github.com/prisma/prisma/issues/7290
    const userSchedule = await this.prisma.schedule.findUnique({
      where: {
        id: input.scheduleId,
      },
      select: {
        userId: true,
        name: true,
        id: true,
      },
    });

    if (!userSchedule) {
      throw new HttpError({
        statusCode: 401,
        message: "Unauthorized",
      });
    }

    if (userSchedule?.userId !== user.id) {
      const hasEditPermission = await hasEditPermissionForUserID({
        ctx: {
          user,
        },
        input: { memberId: userSchedule.userId },
      });
      if (!hasEditPermission) {
        throw new HttpError({
          statusCode: 401,
          message: "Unauthorized",
        });
      }
    }

    let updatedUser;
    if (input.isDefault) {
      const scheduleRepo = new ScheduleRepository(this.prisma);

      const setupDefault = await scheduleRepo.setupDefaultSchedule(user.id, input.scheduleId);
      updatedUser = setupDefault;
    }

    const hasMetadataUpdate = !!input.name || !!input.timeZone;
    const hasAvailabilityUpdate = hasScheduleUpdate || hasDateOverridesUpdate;

    // Nothing to update — return early without touching availability
    if (!hasMetadataUpdate && !hasAvailabilityUpdate) {
      return {
        schedule: userSchedule,
        isDefault: updatedUser
          ? updatedUser.defaultScheduleId === input.scheduleId
          : user.defaultScheduleId === input.scheduleId,
      };
    }

    // Build availability operations conditionally so that weekly schedule
    // and date overrides can be updated independently without wiping each other.
    const availabilityUpdate: Record<string, unknown> = {};

    if (hasScheduleUpdate) {
      // Only delete recurring (weekly) availability; preserve date overrides
      availabilityUpdate.deleteMany = [
        { scheduleId: input.scheduleId, date: null },
      ];
    }

    if (hasDateOverridesUpdate) {
      // Only delete date-specific overrides; preserve recurring availability
      availabilityUpdate.deleteMany = [
        ...(availabilityUpdate.deleteMany as object[] || []),
        { scheduleId: input.scheduleId, date: { not: null } },
      ];
    }

    const createData = [
      ...(hasScheduleUpdate ? weeklyAvailability : []),
      ...(hasDateOverridesUpdate ? dateOverrideAvailability : []),
    ];

    if (createData.length > 0) {
      availabilityUpdate.createMany = { data: createData };
    }

    // Build top-level update data
    const updateData: Record<string, unknown> = {};
    if (input.timeZone !== undefined) {
      updateData.timeZone = input.timeZone;
    }
    if (input.name !== undefined) {
      updateData.name = input.name;
    }
    if (Object.keys(availabilityUpdate).length > 0) {
      updateData.availability = availabilityUpdate;
    }

    const schedule = await this.prisma.schedule.update({
      where: {
        id: input.scheduleId,
      },
      data: updateData,
      select: {
        id: true,
        userId: true,
        name: true,
        availability: true,
        timeZone: true,
        eventType: {
          select: {
            id: true,
            eventName: true,
          },
        },
      },
    });

    const userAvailability = transformScheduleToAvailabilityForAtom(schedule);

    return {
      schedule,
      availability: userAvailability,
      timeZone: schedule.timeZone || user.timeZone,
      isDefault: updatedUser
        ? updatedUser.defaultScheduleId === schedule.id
        : user.defaultScheduleId === schedule.id,
      prevDefaultId: user.defaultScheduleId,
      currentDefaultId: updatedUser ? updatedUser.defaultScheduleId : user.defaultScheduleId,
    };
  }
}

export const updateSchedule = async ({
  input,
  user,
  prisma,
}: IUpdateScheduleOptions & { prisma: PrismaClient }) => {
  const service = new ScheduleService(prisma);
  return service.update({ input, user });
};
