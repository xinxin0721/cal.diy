import { BadRequestException } from "@nestjs/common";

const mockValidateWebhookSubscriberUrl: jest.Mock = jest.fn();
const mockValidateWebhookSubscriberUrlIfChanged: jest.Mock = jest.fn();
jest.mock("@calcom/platform-libraries", () => ({
  validateWebhookSubscriberUrl: (url: string) => mockValidateWebhookSubscriberUrl(url),
  validateWebhookSubscriberUrlIfChanged: (newUrl: string | undefined, existingUrl: string | undefined) =>
    mockValidateWebhookSubscriberUrlIfChanged(newUrl, existingUrl),
}), { virtual: true });

import { validateWebhookUrl, validateWebhookUrlIfChanged } from "./validate-webhook-url";

describe("validateWebhookUrl", () => {
  beforeEach(() => {
    mockValidateWebhookSubscriberUrl.mockReset();
  });

  it("does not throw when URL is valid", () => {
    mockValidateWebhookSubscriberUrl.mockReturnValue({ isValid: true });

    expect(() => validateWebhookUrl("https://example.com/webhook")).not.toThrow();
    expect(mockValidateWebhookSubscriberUrl).toHaveBeenCalledWith("https://example.com/webhook");
  });

  it("throws BadRequestException when URL is invalid", () => {
    mockValidateWebhookSubscriberUrl.mockReturnValue({
      isValid: false,
      code: "PRIVATE_IP",
      error: "Private IP address",
    });

    expect(() => validateWebhookUrl("https://127.0.0.1/webhook")).toThrow(BadRequestException);
    expect(() => validateWebhookUrl("https://127.0.0.1/webhook")).toThrow(
      "Webhook URL is not allowed: Private IP address"
    );
  });

  it("includes error message from validation result", () => {
    mockValidateWebhookSubscriberUrl.mockReturnValue({
      isValid: false,
      code: "BLOCKED_HOSTNAME",
      error: "Blocked hostname",
    });

    expect(() => validateWebhookUrl("https://localhost/webhook")).toThrow(
      "Webhook URL is not allowed: Blocked hostname"
    );
  });
});

describe("validateWebhookUrlIfChanged", () => {
  beforeEach(() => {
    mockValidateWebhookSubscriberUrlIfChanged.mockReset();
  });

  it("does not throw when validation returns null (URL unchanged)", () => {
    mockValidateWebhookSubscriberUrlIfChanged.mockReturnValue(null);

    expect(() =>
      validateWebhookUrlIfChanged("https://same.com/webhook", "https://same.com/webhook")
    ).not.toThrow();
    expect(mockValidateWebhookSubscriberUrlIfChanged).toHaveBeenCalledWith(
      "https://same.com/webhook",
      "https://same.com/webhook"
    );
  });

  it("does not throw when validation returns valid result", () => {
    mockValidateWebhookSubscriberUrlIfChanged.mockReturnValue({ isValid: true });

    expect(() =>
      validateWebhookUrlIfChanged("https://new.com/webhook", "https://old.com/webhook")
    ).not.toThrow();
  });

  it("throws when new URL is different and invalid", () => {
    mockValidateWebhookSubscriberUrlIfChanged.mockReturnValue({
      isValid: false,
      code: "HTTPS_ONLY",
      error: "Only HTTPS URLs are allowed",
    });

    expect(() =>
      validateWebhookUrlIfChanged("http://new.com/webhook", "https://old.com/webhook")
    ).toThrow(BadRequestException);
  });

  it("does not throw when new URL is undefined", () => {
    mockValidateWebhookSubscriberUrlIfChanged.mockReturnValue(null);

    expect(() => validateWebhookUrlIfChanged(undefined, "https://existing.com/webhook")).not.toThrow();
  });

  it("validates when existing URL is undefined and new URL is provided", () => {
    mockValidateWebhookSubscriberUrlIfChanged.mockReturnValue({ isValid: true });

    expect(() => validateWebhookUrlIfChanged("https://new.com/webhook", undefined)).not.toThrow();
    expect(mockValidateWebhookSubscriberUrlIfChanged).toHaveBeenCalledWith(
      "https://new.com/webhook",
      undefined
    );
  });
});
