// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AuthRequiredCard } from "@/components/auth-required-card";

afterEach(cleanup);

describe("AuthRequiredCard", () => {
  it("shows the page's own words, and returns there after sign in", () => {
    render(<AuthRequiredCard next="/calendar" title="sign in to see your calendar" description="It is private." />);
    expect(screen.getByRole("heading", { name: "sign in to see your calendar" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute(
      "href",
      expect.stringContaining(encodeURIComponent("/calendar"))
    );
  });

  it("never shows internal wording that a page still passes in", () => {
    const { container } = render(
      <AuthRequiredCard
        next="/x"
        title="Sign in with Supabase to use this."
        description="These tables are protected by RLS."
      />
    );
    expect(container.textContent).not.toMatch(/supabase|RLS|tables/i);
    expect(screen.getByRole("heading")).toBeInTheDocument();
  });
});
