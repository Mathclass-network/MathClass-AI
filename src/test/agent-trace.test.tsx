import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AgentTrace } from "@/components/chat/AgentTrace";
import type { TraceStep } from "@/lib/chat";

const done: TraceStep[] = [
  { id: "s1", kind: "thinking", label: "Reading your question", status: "done", ms: 900 },
  {
    id: "s2",
    kind: "tool",
    label: "Reading sleep data",
    tool: "get_sleep",
    status: "done",
    ms: 400,
    preview: "12 KB · loaded",
  },
  {
    id: "s3",
    kind: "thinking",
    label: "Reviewing your data",
    status: "done",
    ms: 600,
    text: "Sleep was shorter on the hard days.",
  },
];

describe("AgentTrace", () => {
  it("folds finished steps away behind the total time", () => {
    render(<AgentTrace steps={done} running={false} />);

    expect(screen.getByText("Thought for 1.9s")).toBeInTheDocument();
    expect(screen.queryByText("Reading your question")).not.toBeInTheDocument();
    expect(screen.queryByText("Reading sleep data")).not.toBeInTheDocument();
  });

  it("opens the steps again on a click", () => {
    render(<AgentTrace steps={done} running={false} />);

    fireEvent.click(screen.getByRole("button", { name: /Thought for 1.9s/ }));

    expect(screen.getByText("Reading your question")).toBeInTheDocument();
    expect(screen.getByText("Reading sleep data")).toBeInTheDocument();
    expect(screen.getByText("12 KB · loaded")).toBeInTheDocument();
    expect(screen.queryByText("Sleep was shorter on the hard days.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show reasoning" }));
    expect(screen.getByText("Sleep was shorter on the hard days.")).toBeInTheDocument();
  });

  it("stops saying Thinking… once the turn is over, even if a step was left open", () => {
    const leftover: TraceStep[] = [
      { id: "s1", kind: "thinking", label: "Reading your question", status: "active" },
    ];
    render(<AgentTrace steps={leftover} running={false} />);

    expect(screen.queryByText("Thinking…")).not.toBeInTheDocument();
    expect(screen.getByText("Thought process")).toBeInTheDocument();
  });

  it("shows every step while the turn is running", () => {
    const running: TraceStep[] = [
      { id: "s1", kind: "thinking", label: "Reading your question", status: "done", ms: 400 },
      { id: "s2", kind: "tool", label: "Reading sleep data", status: "active" },
    ];
    render(<AgentTrace steps={running} running />);

    expect(screen.getByText("Thinking…")).toBeInTheDocument();
    expect(screen.getByText("Reading sleep data")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show reasoning" })).not.toBeInTheDocument();
  });
});
