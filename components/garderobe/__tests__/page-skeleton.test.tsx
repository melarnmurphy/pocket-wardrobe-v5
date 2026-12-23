// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PageSkeleton } from "@/components/garderobe/page-skeleton";

afterEach(cleanup);

describe("PageSkeleton", () => {
  it.each(["grid", "list", "detail", "form", "split"] as const)(
    "announces the %s variant once and does not move",
    (variant) => {
      const { container } = render(<PageSkeleton variant={variant} width="narrow" />);
      expect(screen.getAllByRole("status")).toHaveLength(1);
      expect(screen.getByRole("status")).toHaveTextContent("Loading");
      expect(container.firstElementChild).toHaveAttribute("aria-busy", "true");
      expect(container.innerHTML).not.toContain("animate");
    }
  );
});
