/**
 * Direct model providers (Groq and Google AI Studio).
 *
 * Those models are addressed with a provider prefix — `groq:…` or `gemini:…` —
 * which routes the round through /api/ai/chat instead of Puter. The keys stay in
 * the server environment, so nothing secret reaches the browser.
 */

export type ApiProvider = "groq" | "gemini";

export type ProviderModel = { provider: ApiProvider; model: string };

const PREFIXES: Record<string, ApiProvider> = {
  groq: "groq",
  gemini: "gemini",
  google: "gemini",
};

/** Split `groq:llama-3.3-70b-versatile` into its provider and model. */
export function providerForModel(id: string): ProviderModel | null {
  const colon = id.indexOf(":");
  if (colon <= 0) return null;
  const provider = PREFIXES[id.slice(0, colon).trim().toLowerCase()];
  const model = id.slice(colon + 1).trim();
  return provider && model ? { provider, model } : null;
}

export function providerLabel(provider: ApiProvider): string {
  return provider === "groq" ? "Groq" : "Google AI Studio";
}

/** The variable a deployment reads the key from. */
export const PROVIDER_ENV: Record<ApiProvider, string> = {
  groq: "GROQ_API_KEY",
  gemini: "GOOGLE_AI_STUDIO_API_KEY",
};
