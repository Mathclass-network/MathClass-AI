import { describe, expect, it } from "vitest";

import { CURATED_MODELS } from "@/lib/models";
import { providerForModel } from "@/lib/providers";

describe("provider model ids", () => {
  it("splits the provider prefix", () => {
    expect(providerForModel("groq:llama-3.3-70b-versatile")).toEqual({
      provider: "groq",
      model: "llama-3.3-70b-versatile",
    });
    expect(providerForModel("openai/gpt-oss-120b")).toBeNull();
    expect(providerForModel("gemini:gemini-2.5-flash")).toEqual({
      provider: "gemini",
      model: "gemini-2.5-flash",
    });
    expect(providerForModel("google:gemini-2.5-pro")).toEqual({
      provider: "gemini",
      model: "gemini-2.5-pro",
    });
  });

  it("leaves Puter ids alone", () => {
    expect(providerForModel("gpt-5.6")).toBeNull();
    expect(providerForModel("")).toBeNull();
    expect(providerForModel("groq:")).toBeNull();
  });

  it("offers both providers in the curated picker", () => {
    const providers = new Set(CURATED_MODELS.map((model) => providerForModel(model.id)?.provider));
    expect(providers.has("groq")).toBe(true);
    expect(providers.has("gemini")).toBe(true);
  });
});
