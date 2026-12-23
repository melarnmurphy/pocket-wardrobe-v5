// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SegmentedChips } from "@/components/garderobe/choice";
import { Field, MoneyField, Select } from "@/components/garderobe/field";
import { formatAud, formatMeetingTime, parseAudToCents } from "@/components/garderobe/format";
import { PillButton } from "@/components/garderobe/pill-button";

afterEach(cleanup);

describe("PillButton pending", () => {
  it("keeps focus, says what it is doing, and ignores presses and form submits", () => {
    const onClick = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const view = (pending: boolean) => (
      <form onSubmit={onSubmit}>
        <PillButton type="submit" onClick={onClick} pending={pending} pendingLabel="signing in">
          sign in
        </PillButton>
      </form>
    );
    const { rerender } = render(view(false));
    screen.getByRole("button", { name: "sign in" }).focus();

    rerender(view(true));
    const button = screen.getByRole("button", { name: "signing in" });
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(view(false));
    fireEvent.click(screen.getByRole("button", { name: "sign in" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("holds both labels at all times, which is what keeps the width still", () => {
    render(
      <PillButton pending={false} pendingLabel="saving">
        save changes
      </PillButton>
    );
    expect(screen.getByText("saving")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: "save changes" })).toBeInTheDocument();
  });

  it("is named without a pending label", () => {
    render(<PillButton pending>save</PillButton>);
    expect(screen.getByRole("button", { name: "working" })).toBeInTheDocument();
  });
});

describe("fields", () => {
  it("ties the label, hint and error to the control", () => {
    render(<Field label="email" hint="We only use it to sign you in." error="Enter an email address." />);
    const input = screen.getByLabelText("email");
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription("We only use it to sign you in. Enter an email address.");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter an email address.");
  });

  it("has no error state without an error", () => {
    render(<Select label="condition" placeholder="choose one" options={[{ value: "good", label: "good" }]} />);
    expect(screen.getByLabelText("condition")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("condition")).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("gives the form whole cents and never turns an empty price into zero", () => {
    const onChangeCents = vi.fn();
    const { container } = render(<MoneyField label="your ask" name="ask_cents" onChangeCents={onChangeCents} />);
    const hidden = container.querySelector<HTMLInputElement>('input[name="ask_cents"]');
    expect(hidden).toHaveValue("");

    fireEvent.change(screen.getByLabelText("your ask"), { target: { value: "45.50" } });
    expect(hidden).toHaveValue("4550");
    expect(onChangeCents).toHaveBeenLastCalledWith(4550);

    fireEvent.change(screen.getByLabelText("your ask"), { target: { value: "" } });
    expect(hidden).toHaveValue("");
    expect(onChangeCents).toHaveBeenLastCalledWith(null);
  });

  it("explains an unreadable amount once the person leaves the field", () => {
    render(<MoneyField label="your ask" />);
    const input = screen.getByLabelText("your ask");
    fireEvent.change(input, { target: { value: "about 40" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.blur(input);
    expect(screen.getByRole("alert")).toHaveTextContent("such as 45 or 45.50");
  });

  it("offers segmented chips as a named radio group", () => {
    const onChange = vi.fn();
    render(
      <SegmentedChips
        legend="distance"
        value="5"
        onChange={onChange}
        options={[
          { value: "5", label: "5 km" },
          { value: "15", label: "15 km" }
        ]}
      />
    );
    expect(screen.getByRole("group", { name: "distance" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "5 km" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "15 km" }));
    expect(onChange).toHaveBeenCalledWith("15");
  });
});

describe("format", () => {
  it("formats and reads Australian dollars", () => {
    expect([9500, 440, 123456700, 0].map(formatAud)).toEqual(["A$95", "A$4.40", "A$1,234,567", "A$0"]);
    expect(["A$1,250.5", " 45 ", ".5", "$20"].map(parseAudToCents)).toEqual([125050, 4500, 50, 2000]);
    expect(["", "4.555", "-5", "ten", "."].map(parseAudToCents)).toEqual([null, null, null, null, null]);
  });

  it("shows a meeting in Adelaide time, in summer and in winter", () => {
    expect(formatMeetingTime("2027-01-09T08:00:00Z", "Australia/Adelaide")).toEqual({ time: "6:30 pm", day: "saturday 9 january" });
    expect(formatMeetingTime("2027-07-10T09:00:00Z", "Australia/Adelaide")).toEqual({ time: "6:30 pm", day: "saturday 10 july" });
    expect(formatMeetingTime("not a date", "Australia/Adelaide")).toBeNull();
  });
});
