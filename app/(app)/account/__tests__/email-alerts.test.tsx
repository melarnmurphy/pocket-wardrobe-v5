// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const save = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock("../actions", () => ({ setEmailAlertsAction: save }));
vi.mock("@/lib/ui/app-toast", () => ({ showAppToast: toast }));

import { EmailAlerts } from "../email-alerts";

const theSwitch = () => screen.getByRole("switch", { name: /email me about messages/i });

describe("EmailAlerts", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("saves as it is pressed", async () => {
    save.mockResolvedValue({ status: "success" });
    render(<EmailAlerts enabled />);
    fireEvent.click(theSwitch());
    await waitFor(() => expect(save).toHaveBeenCalledWith(false));
    expect(theSwitch().getAttribute("aria-checked")).toBe("false");
  });

  it("goes back when it could not be saved", async () => {
    save.mockResolvedValue({ status: "error", message: "Try again." });
    render(<EmailAlerts enabled />);
    fireEvent.click(theSwitch());
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(theSwitch().getAttribute("aria-checked")).toBe("true");
  });
});
