import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PromptBar from "@/components/chat/PromptBar";
import type { ToneId } from "@/lib/models";

const PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function Harness({
  onSubmit,
  onPickImage,
  onRemoveImage,
  image,
}: {
  onSubmit: (text: string) => void;
  onPickImage?: ((file: File) => void) | undefined;
  onRemoveImage?: (() => void) | undefined;
  image?: string | null | undefined;
}) {
  const [value, setValue] = useState("");
  const [tone, setTone] = useState<ToneId>("coach");
  return (
    <>
      <PromptBar
        value={value}
        onChange={setValue}
        onSubmit={onSubmit}
        onStop={() => undefined}
        busy={false}
        tone={tone}
        onToneChange={setTone}
        image={image}
        onPickImage={onPickImage}
        onRemoveImage={onRemoveImage}
      />
      <p data-testid="tone">{tone}</p>
    </>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("PromptBar", () => {
  it("cycles the hint while the field is empty", () => {
    vi.useFakeTimers();
    render(<Harness onSubmit={vi.fn()} />);

    expect(screen.getByText("Ask anything")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(4700);
    });
    expect(screen.getByText("Research a topic with sources")).toBeInTheDocument();
  });

  it("submits typed text with Enter", () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);

    const textarea = screen.getByLabelText("Ask anything");
    fireEvent.change(textarea, { target: { value: "What is a black hole?" } });
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(onSubmit).toHaveBeenCalledWith("What is a black hole?");
  });

  it("drops menus upward when the composer sits at the bottom", () => {
    render(
      <PromptBar
        value=""
        onChange={() => undefined}
        onSubmit={() => undefined}
        onStop={() => undefined}
        busy={false}
        tone="coach"
        onToneChange={() => undefined}
        dropUp
      />,
    );

    fireEvent.click(screen.getByLabelText("Add"));
    expect(
      screen.getByRole("option", { name: "Upload image" }).closest("[data-side]"),
    ).toHaveAttribute("data-side", "up");
  });

  it("handles an image from the plus menu", () => {
    const onPickImage = vi.fn();
    const onRemoveImage = vi.fn();
    const { rerender } = render(
      <Harness onSubmit={vi.fn()} onPickImage={onPickImage} onRemoveImage={onRemoveImage} />,
    );

    fireEvent.click(screen.getByLabelText("Add"));
    expect(screen.getByRole("option", { name: "Upload image" })).toBeInTheDocument();

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["pixels"], "photo.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(onPickImage).toHaveBeenCalledWith(file);

    rerender(
      <Harness
        onSubmit={vi.fn()}
        onPickImage={onPickImage}
        onRemoveImage={onRemoveImage}
        image={PIXEL}
      />,
    );
    fireEvent.click(screen.getByLabelText("Remove image"));
    expect(onRemoveImage).toHaveBeenCalled();
  });

  it("sends with only an image attached", () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} image={PIXEL} />);

    fireEvent.click(screen.getByLabelText("Send message"));

    expect(onSubmit).toHaveBeenCalledWith("");
  });

  it("keeps the tone pill and drops the old view controls", () => {
    render(<Harness onSubmit={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /Balanced/ }));
    fireEvent.click(screen.getByRole("option", { name: "Analyst" }));
    expect(screen.getByTestId("tone").textContent).toBe("analyst");

    expect(screen.queryByLabelText("Quick prompts")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("View")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Accent colour")).not.toBeInTheDocument();
  });
});
