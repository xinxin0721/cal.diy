import { render, screen } from "@testing-library/react";

import { CalendarSwitchComponent } from "./CalendarSwitch";

const defaultProps = {
  title: "Work Calendar",
  externalId: "work@google.com",
  type: "google_calendar",
  isChecked: true,
  name: "Work Calendar",
  credentialId: 1,
  delegationCredentialId: null,
  eventTypeId: null,
  isLoading: false,
};

describe("CalendarSwitchComponent", () => {
  test("renders calendar name", () => {
    render(
      <CalendarSwitchComponent {...defaultProps}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );
    expect(screen.getByText("Work Calendar")).toBeInTheDocument();
  });

  test("shows 'Adding events to' badge when destination is true", () => {
    render(
      <CalendarSwitchComponent {...defaultProps} destination={true}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );
    expect(screen.getByText("Adding events to")).toBeInTheDocument();
  });

  test("does not show destination badge when destination is false", () => {
    render(
      <CalendarSwitchComponent {...defaultProps} destination={false}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );
    expect(screen.queryByText("Adding events to")).not.toBeInTheDocument();
  });

  test("does not show destination badge when destination is undefined", () => {
    render(
      <CalendarSwitchComponent {...defaultProps}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );
    expect(screen.queryByText("Adding events to")).not.toBeInTheDocument();
  });

  test("uses custom translation for destination badge", () => {
    render(
      <CalendarSwitchComponent
        {...defaultProps}
        destination={true}
        translations={{ spanText: "事件写入目标" }}>
        <input type="checkbox" />
      </CalendarSwitchComponent>
    );
    expect(screen.queryByText("Adding events to")).not.toBeInTheDocument();
    expect(screen.getByText("事件写入目标")).toBeInTheDocument();
  });
});
