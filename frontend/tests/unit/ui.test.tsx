import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MockBadge } from "@/components/ui/MockBadge";
import { ProductImage } from "@/components/ui/ProductImage";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { Tabs } from "@/components/ui/Tabs";
import { TextField } from "@/components/ui/TextField";

afterEach(cleanup);

const sections = [
  { id: "overview", label: "Overview", content: <p>Overview panel</p> },
  { id: "ingredients", label: "Ingredients", content: <p>Ingredients panel</p> },
  { id: "reviews", label: "Reviews", content: <p>Reviews panel</p> },
];

describe("Tabs", () => {
  it("moves with arrow, Home and End keys and keeps only the selected tab in the tab order", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Tabs label="Product sections" tabs={sections} onChange={onChange} />);
    const [overview, ingredients, reviews] = screen.getAllByRole("tab");

    expect(overview.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Overview panel");

    await user.tab();
    expect(document.activeElement).toBe(overview);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(ingredients);
    expect(ingredients.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Ingredients panel");

    await user.keyboard("{End}");
    expect(document.activeElement).toBe(reviews);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(overview);
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(reviews);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(overview);

    expect(onChange).toHaveBeenLastCalledWith("overview");
    expect(screen.getAllByRole("tab").filter((tab) => tab.tabIndex === 0)).toEqual([overview]);
  });

  it("falls back to the first tab when the default id is unknown", () => {
    render(<Tabs label="Product sections" tabs={sections} defaultTabId="missing" />);
    expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe("true");
  });
});

describe("TextField", () => {
  it("connects the label, hint and error to the input", () => {
    render(<TextField label="Routine name" hint="Up to 40 characters" error="Enter a name" />);
    const input = screen.getByLabelText("Routine name");

    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(describedBy.map((id) => document.getElementById(id)?.textContent)).toEqual([
      "Up to 40 characters",
      "Enter a name",
    ]);
  });

  it("is not marked invalid when there is no error", () => {
    render(<TextField label="Routine name" />);
    const input = screen.getByLabelText("Routine name");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("ProductImage", () => {
  it("labels an illustration as not a product photo", () => {
    render(<ProductImage image={{ kind: "illustration", shape: "jar", tone: "#e8d5cc" }} productName="Daily Dew" />);
    expect(screen.getByRole("img", { name: "Illustration of Daily Dew, not a product photo" })).toBeTruthy();
    expect(screen.getByText("Illustrative product")).toBeTruthy();
  });

  it("shows a clear placeholder when there is no image", () => {
    render(<ProductImage image={null} productName="Calm Barrier Balm" />);
    expect(screen.getByRole("img", { name: "No image available for Calm Barrier Balm" })).toBeTruthy();
  });
});

describe("StatusMessage and MockBadge", () => {
  it("announces errors at once and confirmations politely", () => {
    render(
      <>
        <StatusMessage tone="error" title="Saved data couldn't be read" />
        <StatusMessage tone="success" title="Saved data was reset" />
      </>,
    );
    expect(screen.getByRole("alert").textContent).toContain("Saved data couldn't be read");
    expect(screen.getByRole("status").textContent).toContain("Saved data was reset");
  });

  it("labels example data as fictional", () => {
    render(<MockBadge />);
    expect(screen.getByText("Fictional example")).toBeTruthy();
  });
});
