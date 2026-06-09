import type { SSRFValidationResult } from "@calcom/lib/ssrfProtection";
import { validateUrlForSSRFSync } from "@calcom/lib/ssrfProtection";

export function validateWebhookSubscriberUrl(subscriberUrl: string): SSRFValidationResult {
  return validateUrlForSSRFSync(subscriberUrl);
}

export function validateWebhookSubscriberUrlIfChanged(
  newUrl: string | undefined,
  existingUrl: string | undefined
): SSRFValidationResult | null {
  if (!newUrl || newUrl === existingUrl) return null;
  return validateUrlForSSRFSync(newUrl);
}
