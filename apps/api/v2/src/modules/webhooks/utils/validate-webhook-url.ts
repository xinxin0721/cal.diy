import { BadRequestException } from "@nestjs/common";
import type { SSRFValidationResult } from "@calcom/platform-libraries";
import {
  validateWebhookSubscriberUrl,
  validateWebhookSubscriberUrlIfChanged,
} from "@calcom/platform-libraries";

export function validateWebhookUrl(subscriberUrl: string): void {
  const validation = validateWebhookSubscriberUrl(subscriberUrl);
  if (!validation.isValid) {
    throw new BadRequestException(`Webhook URL is not allowed: ${validation.error}`);
  }
}

export function validateWebhookUrlIfChanged(
  newSubscriberUrl: string | undefined,
  existingSubscriberUrl: string | undefined
): void {
  const validation: SSRFValidationResult | null = validateWebhookSubscriberUrlIfChanged(
    newSubscriberUrl,
    existingSubscriberUrl
  );
  if (validation && !validation.isValid) {
    throw new BadRequestException(`Webhook URL is not allowed: ${validation.error}`);
  }
}
