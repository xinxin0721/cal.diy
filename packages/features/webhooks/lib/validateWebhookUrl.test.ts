import { describe, expect, it, vi } from "vitest";

vi.mock("@calcom/lib/constants", () => ({
  IS_SELF_HOSTED: false,
  IS_PRODUCTION: false,
}));

import { validateWebhookSubscriberUrl, validateWebhookSubscriberUrlIfChanged } from "./validateWebhookUrl";

describe("validateWebhookSubscriberUrl", () => {
  it("allows valid HTTPS URL", () => {
    const result = validateWebhookSubscriberUrl("https://example.com/webhook");
    expect(result.isValid).toBe(true);
  });

  it("rejects private IP URL with code", () => {
    const result = validateWebhookSubscriberUrl("https://10.0.0.1/webhook");
    expect(result).toEqual({
      isValid: false,
      code: "PRIVATE_IP",
      error: "Private IP address",
    });
  });

  it("rejects HTTP URL with code", () => {
    const result = validateWebhookSubscriberUrl("http://example.com/webhook");
    expect(result).toEqual({
      isValid: false,
      code: "HTTPS_ONLY",
      error: "Only HTTPS URLs are allowed",
    });
  });

  it("rejects localhost with code", () => {
    const result = validateWebhookSubscriberUrl("https://localhost/webhook");
    expect(result).toEqual({
      isValid: false,
      code: "BLOCKED_HOSTNAME",
      error: "Blocked hostname",
    });
  });
});

describe("validateWebhookSubscriberUrlIfChanged", () => {
  it("returns null when newUrl is undefined", () => {
    expect(validateWebhookSubscriberUrlIfChanged(undefined, "https://old.com/webhook")).toBeNull();
  });

  it("returns null when URLs are the same", () => {
    expect(
      validateWebhookSubscriberUrlIfChanged("https://same.com/webhook", "https://same.com/webhook")
    ).toBeNull();
  });

  it("validates when URL is changed", () => {
    const result = validateWebhookSubscriberUrlIfChanged(
      "https://new.com/webhook",
      "https://old.com/webhook"
    );
    expect(result).not.toBeNull();
    expect(result!.isValid).toBe(true);
  });

  it("rejects invalid new URL with code", () => {
    const result = validateWebhookSubscriberUrlIfChanged(
      "http://evil.com/webhook",
      "https://old.com/webhook"
    );
    expect(result).toEqual({
      isValid: false,
      code: "HTTPS_ONLY",
      error: "Only HTTPS URLs are allowed",
    });
  });

  it("validates when existingUrl is undefined", () => {
    const result = validateWebhookSubscriberUrlIfChanged("https://new.com/webhook", undefined);
    expect(result).not.toBeNull();
    expect(result!.isValid).toBe(true);
  });

  it("returns null when both URLs are undefined", () => {
    expect(validateWebhookSubscriberUrlIfChanged(undefined, undefined)).toBeNull();
  });
});
