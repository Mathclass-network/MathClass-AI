import { describe, expect, it } from "vitest";

import { chatPath, chatUrlFor, isChatSlug } from "@/lib/chat-url";

describe("chat addresses", () => {
  it("accepts short random ids and rejects reserved or malformed ones", () => {
    expect(isChatSlug("a1b2c3d4")).toBe(true);
    expect(isChatSlug("abcdef")).toBe(true);
    expect(isChatSlug("api-app")).toBe(false);
    expect(isChatSlug("admin")).toBe(false);
    expect(isChatSlug("UPPER")).toBe(false);
    expect(isChatSlug("ab")).toBe(false);
  });

  it("builds shareable path links", () => {
    expect(chatPath("a1b2c3d4")).toBe("/c/a1b2c3d4");
    expect(chatUrlFor("a1b2c3d4")).toBe(`${window.location.origin}/c/a1b2c3d4`);
    expect(chatUrlFor(null)).toBe(`${window.location.origin}/`);
  });
});
