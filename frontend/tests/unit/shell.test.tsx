import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { SiteHeader } from "@/components/layout/SiteHeader";

afterEach(cleanup);

function menuLinks(trigger: HTMLElement) {
  const list = document.getElementById(trigger.getAttribute("aria-controls") ?? "");
  if (!list) throw new Error("Menu list is not linked by aria-controls");
  // A link's title is its <strong> when it also carries a description line.
  return within(list)
    .getAllByRole("link")
    .map((link) => [(link.querySelector("strong") ?? link).textContent, link.getAttribute("href")]);
}

describe("SiteHeader", () => {
  it("starts the tab order with a skip link and shows the announcement strip", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);

    await user.tab();

    const skipLink = screen.getByRole("link", { name: "Skip to main content" });
    expect(document.activeElement).toBe(skipLink);
    expect(skipLink.getAttribute("href")).toBe("#main");
    expect(screen.getByText(/Beauty discovery, made personal/)).toBeTruthy();
  });

  it("opens the Tools menu from the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);
    const tools = screen.getByRole("button", { name: "Tools" });

    await user.tab(); // skip link
    await user.tab(); // GlowNomi home link
    await user.tab(); // Explore
    await user.tab(); // Discover
    await user.tab();
    expect(document.activeElement).toBe(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("link", { name: "My Routine" })).toBeNull();

    await user.keyboard("{Enter}");
    expect(tools.getAttribute("aria-expanded")).toBe("true");
    expect(menuLinks(tools)).toEqual([
      ["My Routine", "/routine"],
      ["Compare Products", "/compare"],
      ["Shelves", "/shelves"],
      ["Explore all skin tools ↗", "/tools"],
    ]);

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: /^My Routine/ }));

    await user.keyboard("{Escape}");
    expect(tools.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(tools);

    // Hidden menu links must not stay in the tab order.
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "About" }));
  });

  it("opens Explore on Skincare, links catalog categories to the Finder and marks the rest as previews", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);
    const explore = screen.getByRole("button", { name: "Explore" });

    await user.click(explore);

    expect(explore.getAttribute("aria-expanded")).toBe("true");
    const skincare = screen.getByRole("button", { name: /^Skincare/ });
    expect(skincare.getAttribute("aria-pressed")).toBe("true");
    expect(menuLinks(explore)).toEqual([
      ["Face Cleansers", "/?q=cleanser#results"],
      ["Wash Off Masks", "/?q=clay#results"],
      ["Overnight Masks", "/?q=overnight#results"],
      ["Serums", "/?q=serum#results"],
      ["General Moisturizers", "/?q=moisturizer#results"],
      ["Sunscreens", "/?q=sunscreen#results"],
      ["All products", "/#finder"],
      ["Browse all Skincare →", "/#finder"],
    ]);
    expect(screen.getByText("Toners").tagName).toBe("SPAN");

    await user.click(screen.getByRole("button", { name: /^Makeup/ }));
    expect(screen.getByRole("button", { name: /^Makeup/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Mascaras").closest("a")).toBeNull();
    expect(screen.getByText("Browse all Makeup · Preview")).toBeTruthy();
  });

  it("opens on mouse hover, closes when the pointer leaves, and stays open while keyboard focus is inside", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);
    const tools = screen.getByRole("button", { name: "Tools" });

    await user.hover(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("true");
    await user.unhover(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("false");

    await user.hover(tools);
    act(() => tools.focus());
    await user.unhover(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps only one menu open at a time", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);
    const explore = screen.getByRole("button", { name: "Explore" });
    const tools = screen.getByRole("button", { name: "Tools" });

    await user.click(explore);
    expect(explore.getAttribute("aria-expanded")).toBe("true");
    await user.hover(tools);

    expect(tools.getAttribute("aria-expanded")).toBe("true");
    expect(explore.getAttribute("aria-expanded")).toBe("false");
  });

  it("closes an open menu when the browser goes Back or Forward", async () => {
    const user = userEvent.setup();
    render(<SiteHeader />);
    const tools = screen.getByRole("button", { name: "Tools" });

    await user.click(tools);
    expect(tools.getAttribute("aria-expanded")).toBe("true");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    expect(tools.getAttribute("aria-expanded")).toBe("false");
  });
});
