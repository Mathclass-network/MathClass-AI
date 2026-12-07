import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OnboardingDialog } from "@/components/chat/OnboardingDialog";

describe("OnboardingDialog", () => {
  it("walks the slides and starts chatting on the last one", () => {
    const onOpenChange = vi.fn();
    render(<OnboardingDialog open onOpenChange={onOpenChange} />);

    expect(screen.getByText("Welcome to Chat Studio")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(screen.getByText("Watch it think")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(screen.getByText("Charts, plans and memory")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start chatting/ }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("skips out", () => {
    const onOpenChange = vi.fn();
    render(<OnboardingDialog open onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
