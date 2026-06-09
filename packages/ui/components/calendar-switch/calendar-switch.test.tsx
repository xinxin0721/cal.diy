import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CalendarSwitchComponent } from "./CalendarSwitch";

vi.mock("@coss/ui/icons", () => ({
  ArrowLeftIcon: ({ className }: { className?: string }) => (
    <span data-testid="arrow-left-icon" className={className} />
  ),
  RotateCwIcon: ({ className }: { className?: string }) => (
    <span data-testid="rotate-cw-icon" className={className} />
  ),
}));

const defaultProps = {
  title: "My Calendar",
  externalId: "cal-123",
  type: "google_calendar",
  isChecked: true,
  name: "My Calendar",
  credentialId: 1,
  delegationCredentialId: null,
  eventTypeId: null,
  isLoading: false,
};

describe("CalendarSwitchComponent", () => {
  it("renders the calendar name", () => {
    render(
      <CalendarSwitchComponent {...defaultProps}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );

    expect(screen.getByText("My Calendar")).toBeInTheDocument();
  });

  it("shows 'Adding events to' badge when destination is true", () => {
    render(
      <CalendarSwitchComponent {...defaultProps} destination={true}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );

    expect(screen.getByText("Adding events to")).toBeInTheDocument();
    expect(screen.getByTestId("arrow-left-icon")).toBeInTheDocument();
  });

  it("does not show badge when destination is false", () => {
    render(
      <CalendarSwitchComponent {...defaultProps} destination={false}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );

    expect(screen.queryByText("Adding events to")).not.toBeInTheDocument();
  });

  it("does not show badge when destination is undefined", () => {
    render(
      <CalendarSwitchComponent {...defaultProps}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );

    expect(screen.queryByText("Adding events to")).not.toBeInTheDocument();
  });

  it("shows loading spinner when isLoading is true", () => {
    render(
      <CalendarSwitchComponent {...defaultProps} isLoading={true}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );

    expect(screen.getByTestId("rotate-cw-icon")).toBeInTheDocument();
  });

  it("supports custom translation text for the badge", () => {
    render(
      <CalendarSwitchComponent
        {...defaultProps}
        destination={true}
        translations={{ spanText: "Événements ajoutés à" }}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );

    expect(screen.getByText("Événements ajoutés à")).toBeInTheDocument();
  });
});
