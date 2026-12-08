/**
 * Provider keys a person brings themselves.
 *
 * The deployment's own Groq, Google AI Studio, Exa and Tavily keys pay for every
 * call, so the routes limit how much one browser may spend. A key added here is
 * billed to its owner: the browser sends it with each request, the route uses it
 * instead of the deployment key, and the rate limit is skipped for that request.
 *
 * Keys live in this browser's localStorage only. They are never written to the
 * server, the chat history or the cloud sync.
 */

import { providerForModel, type ApiProvider } from "@/lib/providers";

export type KeyId = ApiProvider | "exa" | "tavily";
export type ApiKeys = Partial<Record<KeyId, string>>;

const STORAGE_KEY = "chat-studio:api-keys:v1";
const MAX_KEY_CHARS = 200;

export const KEY_FIELDS: { id: KeyId; label: string; hint: string; placeholder: string }[] = [
  {
    id: "groq",
    label: "Groq",
    hint: "Covers groq: models. Make a key at console.groq.com/keys.",
    placeholder: "gsk_…",
  },
  {
    id: "gemini",
    label: "Google AI Studio",
    hint: "Covers gemini: models. Make a key at aistudio.google.com/apikey.",
    placeholder: "AIza…",
  },
  {
    id: "exa",
    label: "Exa",
    hint: "Web search and page reads. Make a key at exa.ai.",
    placeholder: "Exa key",
  },
  {
    id: "tavily",
    label: "Tavily",
    hint: "The second web index. Make a key at tavily.com.",
    placeholder: "tvly-…",
  },
];

/** Keys never contain spaces; cap the length so a paste cannot fill storage. */
export function cleanKey(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, "").slice(0, MAX_KEY_CHARS);
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Saved keys, trimmed. Unreadable storage counts as empty. */
export function loadApiKeys(): ApiKeys {
  const store = storage();
  if (!store) return {};
  try {
    const parsed = JSON.parse(store.getItem(STORAGE_KEY) ?? "{}") as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const record = parsed as Record<string, unknown>;
    const keys: ApiKeys = {};
    for (const field of KEY_FIELDS) {
      const value = cleanKey(record[field.id]);
      if (value) keys[field.id] = value;
    }
    return keys;
  } catch {
    return {};
  }
}

/** Write the whole set. An empty field removes that key. */
export function saveApiKeys(keys: ApiKeys): void {
  const store = storage();
  if (!store) return;
  try {
    const next: ApiKeys = {};
    for (const field of KEY_FIELDS) {
      const value = cleanKey(keys[field.id]);
      if (value) next[field.id] = value;
    }
    store.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode: the keys work for this page only.
  }
}

/** True when at least one key is saved. */
export function hasAnyKey(keys: ApiKeys): boolean {
  return KEY_FIELDS.some((field) => Boolean(keys[field.id]));
}

/** The key that covers a model id, if the person saved one. */
export function keyForModel(model: string, keys: ApiKeys = loadApiKeys()): string {
  const provider = providerForModel(model)?.provider;
  return provider ? (keys[provider] ?? "") : "";
}

/** True when a web key is saved, so lookups run on the person's own quota. */
export function hasWebKey(keys: ApiKeys): boolean {
  return Boolean(keys.exa || keys.tavily);
}

/** The keys to attach to a web request. Null when there are none. */
export function webRequestKeys(keys: ApiKeys = loadApiKeys()): ApiKeys | null {
  const payload: ApiKeys = {};
  if (keys.exa) payload.exa = keys.exa;
  if (keys.tavily) payload.tavily = keys.tavily;
  return Object.keys(payload).length > 0 ? payload : null;
}
