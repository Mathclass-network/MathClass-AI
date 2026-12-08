/**
 * Local send budget.
 *
 * Chats live in the browser and the model endpoint keeps its own server budget,
 * but the tab counters reset on reload. This small log in localStorage survives
 * a reload, so a burst of sends is stopped before it reaches the model.
 *
 * Pure enough to test: callers pass the clock.
 */
import type { WindowLimit } from "@/lib/rate-limit";

/** 30 messages in a rolling five minutes is plenty for a real conversation. */
export const SEND_LIMIT: WindowLimit = { limit: 30, windowMs: 5 * 60_000 };

const KEY = "chat-studio:sends:v1";
const MAX_ENTRIES = 200;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Timestamps still worth keeping, oldest first. Unreadable logs count as empty. */
export function readSends(now = Date.now()): number[] {
  const store = storage();
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((at): at is number => typeof at === "number" && Number.isFinite(at) && at <= now)
      .slice(-MAX_ENTRIES);
  } catch {
    return [];
  }
}

/** Why sending should wait, or null when there is room in the window. */
export function sendLimitReason(now = Date.now()): string | null {
  const recent = readSends(now).filter((at) => now - at < SEND_LIMIT.windowMs);
  if (recent.length < SEND_LIMIT.limit) return null;
  const oldest = recent[0] ?? now;
  const seconds = Math.max(1, Math.ceil((SEND_LIMIT.windowMs - (now - oldest)) / 1000));
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `You've sent ${SEND_LIMIT.limit} messages in the last few minutes. Try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

/** Record one send. Storage failures only disable persistence for this session. */
export function recordSend(now = Date.now()): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(KEY, JSON.stringify([...readSends(now), now].slice(-MAX_ENTRIES)));
  } catch {
    // Private mode: the in-memory session still works.
  }
}

/** Test/reset hook. */
export function clearSendLog(): void {
  try {
    storage()?.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
