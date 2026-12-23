// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SuburbPicker } from "@/components/garderobe/account/suburb-picker";

const NORWOOD = { name: "Norwood", postcode: "5067" };
const NORTH = { name: "North Adelaide", postcode: "5006" };

afterEach(cleanup);

const found = (...suburbs: { name: string; postcode: string }[]) => ({ status: "success" as const, suburbs });

describe("SuburbPicker", () => {
  it("chooses a suburb from the keyboard, without submitting the form", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const search = vi.fn(async () => found(NORTH, NORWOOD));
    render(
      <form onSubmit={onSubmit}>
        <SuburbPicker searchAction={search} defaultValue={null} />
      </form>
    );
    const input = screen.getByRole("combobox", { name: "suburb" });
    fireEvent.change(input, { target: { value: "nor" } });
    expect(await screen.findAllByRole("option")).toHaveLength(2);
    expect(search).toHaveBeenCalledWith("nor");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[1].id);
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);

    expect(input).toHaveValue("norwood");
    expect(input).toHaveAttribute("name", "suburb");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("ignores a slow answer to an earlier search", async () => {
    let answerFirst: (value: ReturnType<typeof found>) => void = () => {};
    const search = vi
      .fn()
      .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)))
      .mockResolvedValueOnce(found(NORWOOD));
    render(<SuburbPicker searchAction={search} defaultValue={null} />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "n" } });
    await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
    fireEvent.change(input, { target: { value: "norw" } });
    expect(await screen.findByRole("option")).toHaveTextContent("norwood");

    answerFirst(found(NORTH));
    await Promise.resolve();
    expect(screen.getByRole("option")).toHaveTextContent("norwood");
  });

  it("says when nothing matches", async () => {
    render(<SuburbPicker searchAction={async () => found()} defaultValue={null} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "narnia" } });
    expect(await screen.findByText(/does not reach "narnia" yet/)).toBeInTheDocument();
  });

  it("explains that the search is down, and keeps what was typed", async () => {
    render(
      <SuburbPicker
        searchAction={async () => {
          throw new Error("down");
        }}
        defaultValue={null}
      />
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "norwood" } });
    expect(await screen.findByText(/could not load suburbs/)).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveValue("norwood");
  });
});
