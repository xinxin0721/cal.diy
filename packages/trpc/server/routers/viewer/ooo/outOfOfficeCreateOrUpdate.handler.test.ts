import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { vi } from "vitest";

import prisma from "@calcom/prisma";

import { outOfOfficeCreateOrUpdate } from "./outOfOfficeCreateOrUpdate.handler";

const mockSendPayload = vi.fn().mockResolvedValue(true);
const mockGetWebhooks = vi.fn().mockResolvedValue([]);

vi.mock("@calcom/prisma", () => {
  const mockObj = {
    outOfOfficeEntry: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      upsert: vi.fn(),
    },
    outOfOfficeReason: {
      findUnique: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    membership: {
      findMany: vi.fn(),
    },
  };
  return {
    default: mockObj,
    prisma: mockObj,
  };
});

vi.mock("@calcom/features/webhooks/lib/getWebhooks", () => ({
  default: (...args: unknown[]) => mockGetWebhooks(...args),
}));

vi.mock("@calcom/features/webhooks/lib/sendPayload", () => ({
  default: (...args: unknown[]) => mockSendPayload(...args),
}));

vi.mock("@calcom/emails/workflow-email-service", () => ({
  sendBookingRedirectNotification: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@calcom/i18n/server", () => ({
  getTranslation: vi.fn().mockResolvedValue((key: string) => key),
}));

const mockUser = {
  id: 4,
  username: "pro",
  email: "pro@example.com",
  password: {
    hash: "",
    userId: 0,
  },
  completedOnboarding: true,
  identityProvider: "CAL",
  profiles: [],
  avatar: "",
  organization: null,
  organizationId: null,
  locale: "en",
  timeZone: "UTC",
  defaultScheduleId: null,
  email_verified: true,
  name: null,
  theme: null,
} as const;

const baseInput = {
  dateRange: {
    startDate: new Date("2024-12-01T00:00:00.000Z"),
    endDate: new Date("2024-12-05T00:00:00.000Z"),
  },
  startDateOffset: 0,
  endDateOffset: 0,
  reasonId: 1,
  notes: "On vacation, back soon!",
  toTeamUserId: null as number | null,
  uuid: undefined as string | undefined,
  showNotePublicly: undefined as boolean | undefined,
};

const baseUpertResult = {
  id: 1,
  start: new Date("2024-12-01T00:00:00.000Z"),
  end: new Date("2024-12-05T23:59:59.999Z"),
  createdAt: new Date("2024-11-22T00:00:00.000Z"),
  updatedAt: new Date("2024-11-22T00:00:00.000Z"),
  notes: "On vacation, back soon!",
  reasonId: 1,
  uuid: "test-uuid-123",
  userId: 4,
};

const webhookSubscriber = {
  id: "wh1",
  subscriberUrl: "https://example.com/webhook",
  payloadTemplate: null,
  appId: null,
  secret: null,
  version: "2021-06-29" as const,
};

/**
 * Sets up Prisma mocks so the handler reaches the webhook-sending step.
 * Call order matters — each Prisma call in the handler must be mocked in sequence.
 */
function setupSuccessfulFlow(opts: { showNotePublicly: boolean; toUserId?: number }) {
  const { showNotePublicly, toUserId } = opts;
  const upsertResult = { ...baseUpertResult, showNotePublicly, toUserId: toUserId ?? null };

  // 1. findFirst: infinite redirect check → no conflict
  prisma.outOfOfficeEntry.findFirst.mockResolvedValueOnce(null);
  // 2. findFirst: duplicate entry check → no duplicate
  prisma.outOfOfficeEntry.findFirst.mockResolvedValueOnce(null);
  // 3. findUnique: previous entry by uuid → none
  prisma.outOfOfficeEntry.findUnique.mockResolvedValueOnce(null);

  if (toUserId) {
    // 4. findUnique: toTeamUserId validation (must come before upsert)
    prisma.user.findUnique.mockResolvedValueOnce({ id: toUserId });
  }

  // 5. upsert: create/update entry
  prisma.outOfOfficeEntry.upsert.mockResolvedValueOnce(upsertResult);
  // 6. findUnique: resultRedirect (selectOOOEntries)
  prisma.outOfOfficeEntry.findUnique.mockResolvedValueOnce(upsertResult);

  if (toUserId) {
    // 7. findUnique: toUser details for payload
    prisma.user.findUnique.mockResolvedValueOnce({
      name: "Redirect User",
      username: "redirectuser",
      timeZone: "UTC",
      email: "redirect@example.com",
    });
    // 8. findUnique: userToNotify for email
    prisma.user.findUnique.mockResolvedValueOnce({
      email: "redirect@example.com",
      username: "redirectuser",
    });
  }

  // outOfOfficeReason.findUnique
  prisma.outOfOfficeReason.findUnique.mockResolvedValueOnce({ reason: "Vacation", emoji: "🏖️" });

  // membership.findMany
  prisma.membership.findMany.mockResolvedValueOnce([]);
}

describe("outOfOfficeCreateOrUpdate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.setSystemTime(new Date("2024-11-22T03:23:45Z"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should throw error if start date is after end date", async () => {
    const input = {
      ...baseInput,
      dateRange: {
        startDate: new Date("2024-11-23T23:00:00.000Z"),
        endDate: new Date("2024-11-22T23:00:00.000Z"),
      },
    };

    await expect(outOfOfficeCreateOrUpdate({ ctx: { user: mockUser }, input })).rejects.toThrow(
      "start_date_must_be_before_end_date"
    );
  });

  it("should handle timezone offset correctly", async () => {
    const input = {
      ...baseInput,
      dateRange: {
        startDate: new Date("2025-03-28T23:00:00.000Z"),
        endDate: new Date("2025-04-01T22:00:00.000Z"),
      },
      startDateOffset: 60,
      endDateOffset: 120,
    };
    const startTimeUtc = "2025-03-29T00:00:00.000Z";
    const endTimeUtc = "2025-04-02T23:59:59.999Z";

    await outOfOfficeCreateOrUpdate({
      ctx: { user: mockUser },
      input,
    });

    expect(prisma.outOfOfficeEntry.findFirst).toHaveBeenNthCalledWith(1, {
      select: {
        toUserId: true,
        userId: true,
      },
      where: {
        OR: [
          {
            AND: [
              { start: { lte: endTimeUtc } },
              { end: { gte: startTimeUtc } },
            ],
          },
          {
            AND: [
              { start: { gte: startTimeUtc } },
              { end: { lte: endTimeUtc } },
            ],
          },
        ],
        toUserId: 4,
      },
    });
  });

  describe("showNotePublicly in webhook payload", () => {
    it("should include notes and showNotePublicly:true when notes are public (no redirect user)", async () => {
      setupSuccessfulFlow({ showNotePublicly: true });
      mockGetWebhooks.mockResolvedValueOnce([webhookSubscriber]);

      await outOfOfficeCreateOrUpdate({
        ctx: { user: mockUser },
        input: { ...baseInput, showNotePublicly: true },
      });

      expect(mockSendPayload).toHaveBeenCalledTimes(1);
      const payload = mockSendPayload.mock.calls[0][4] as { oooEntry: Record<string, unknown> };
      expect(payload.oooEntry.notes).toBe("On vacation, back soon!");
      expect(payload.oooEntry.showNotePublicly).toBe(true);
      expect(payload.oooEntry.toUser).toBeNull();
    });

    it("should omit notes (null) and set showNotePublicly:false when notes are private (no redirect user)", async () => {
      setupSuccessfulFlow({ showNotePublicly: false });
      mockGetWebhooks.mockResolvedValueOnce([webhookSubscriber]);

      await outOfOfficeCreateOrUpdate({
        ctx: { user: mockUser },
        input: { ...baseInput, showNotePublicly: false },
      });

      expect(mockSendPayload).toHaveBeenCalledTimes(1);
      const payload = mockSendPayload.mock.calls[0][4] as { oooEntry: Record<string, unknown> };
      expect(payload.oooEntry.notes).toBeNull();
      expect(payload.oooEntry.showNotePublicly).toBe(false);
      expect(payload.oooEntry.toUser).toBeNull();
    });

    it("should include notes and showNotePublicly:true when notes are public (with redirect user)", async () => {
      setupSuccessfulFlow({ showNotePublicly: true, toUserId: 10 });
      mockGetWebhooks.mockResolvedValueOnce([webhookSubscriber]);

      await outOfOfficeCreateOrUpdate({
        ctx: { user: mockUser },
        input: { ...baseInput, toTeamUserId: 10, showNotePublicly: true },
      });

      expect(mockSendPayload).toHaveBeenCalledTimes(1);
      const payload = mockSendPayload.mock.calls[0][4] as { oooEntry: Record<string, unknown> };
      expect(payload.oooEntry.notes).toBe("On vacation, back soon!");
      expect(payload.oooEntry.showNotePublicly).toBe(true);
      expect(payload.oooEntry.toUser).toEqual(
        expect.objectContaining({ id: 10, email: "redirect@example.com" })
      );
    });

    it("should omit notes (null) and set showNotePublicly:false when notes are private (with redirect user)", async () => {
      setupSuccessfulFlow({ showNotePublicly: false, toUserId: 10 });
      mockGetWebhooks.mockResolvedValueOnce([webhookSubscriber]);

      await outOfOfficeCreateOrUpdate({
        ctx: { user: mockUser },
        input: { ...baseInput, toTeamUserId: 10, showNotePublicly: false },
      });

      expect(mockSendPayload).toHaveBeenCalledTimes(1);
      const payload = mockSendPayload.mock.calls[0][4] as { oooEntry: Record<string, unknown> };
      expect(payload.oooEntry.notes).toBeNull();
      expect(payload.oooEntry.showNotePublicly).toBe(false);
      expect(payload.oooEntry.toUser).toEqual(
        expect.objectContaining({ id: 10, email: "redirect@example.com" })
      );
    });
  });
});
