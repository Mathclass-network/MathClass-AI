import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatApp } from "@/components/chat/ChatApp";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("chat-studio:onboarded:v1", "1");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("empty-state presets", () => {
  it("shows a different set of four on each load", async () => {
    const first = render(<ChatApp />);
    expect(await screen.findByRole("button", { name: "Research a topic" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Make a chart" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Explain simply" })).not.toBeInTheDocument();
    // Only three fit on a phone: the fourth pill is desktop-only.
    expect(screen.getByRole("button", { name: "Make a chart" }).className).toContain("hidden");
    first.unmount();

    render(<ChatApp />);
    expect(await screen.findByRole("button", { name: "Explain simply" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Debug code" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Research a topic" })).not.toBeInTheDocument();
  });

  it("deals a new set of prompts from the shuffle button", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    render(<ChatApp />);

    expect(await screen.findByRole("button", { name: "Research a topic" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Shuffle suggestions" }));

    expect(await screen.findByRole("button", { name: "Explain simply" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Debug code" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Research a topic" })).not.toBeInTheDocument();
  });

  it("has no connect button and keeps search in the sidebar", async () => {
    render(<ChatApp />);

    expect(await screen.findByRole("button", { name: "Search this site" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Chat" })).toBeInTheDocument();
    expect(document.querySelector(".lucide-panel-left")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Connect/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Apps")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Search this site" }));
    expect(await screen.findByLabelText("Search query")).toBeInTheDocument();
  });

  it("keeps the sidebar clean and credits the builder", async () => {
    render(<ChatApp />);

    expect(await screen.findByRole("button", { name: "Share" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Upgrade/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Get unlimited access")).not.toBeInTheDocument();
    expect(screen.queryByText("How it works")).not.toBeInTheDocument();
    expect(screen.queryByText("Donate")).not.toBeInTheDocument();
    expect(screen.getByText(/Built by Sawyer Schulz/)).toBeInTheDocument();
    expect(screen.getByText(/v1\.1\.0/)).toBeInTheDocument();
  });

  it("picks the model from inside the prompt box", async () => {
    render(<ChatApp />);

    fireEvent.click(await screen.findByRole("button", { name: "Model" }));
    expect(await screen.findByRole("listbox")).toBeInTheDocument();
  });
});
