/**
 * Local send budget.
 *
 * Chats live in the browser and the model endpoint keeps its own server budget,
 * but free messages are counted here: a short burst window, an hour cap and a
 * day cap. The log in localStorage survives a reload, so the limits hold for the
 * browser and not just the tab.
 *
 * Pure enough to test: callers pass the clock.
 */
import type { WindowLimit } from "@/lib/rate-limit";

export type SendWindow = WindowLimit & {
  id: "burst" | "hour" | "day";
  label: string;
};

/** Free messages: 2 every 4 minutes, 8 an hour, 20 a day. */
export const SEND_WINDOWS: readonly SendWindow[] = [
  { id: "burst", label: "Every 4 minutes", limit: 2, windowMs: 4 * 60_000 },
  { id: "hour", label: "Each hour", limit: 8, windowMs: 60 * 60_000 },
  { id: "day", label: "Each day", limit: 20, windowMs: 24 * 60 * 60_000 },
];

export type SendWindowUsage = {
  id: SendWindow["id"];
  label: string;
  used: number;
  limit: number;
  windowMs: number;
  /** Milliseconds until a slot frees up; 0 when the window has room. */
  nextSlotMs: number;
};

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

function minutesText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.max(1, Math.ceil(minutes / 60));
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/** How much of every limit this browser has used right now. */
export function readSendUsage(now = Date.now()): SendWindowUsage[] {
  const sends = readSends(now);
  return SEND_WINDOWS.map((window) => {
    const recent = sends.filter((at) => now - at < window.windowMs);
    const oldest = recent[0] ?? now;
    return {
      id: window.id,
      label: window.label,
      used: recent.length,
      limit: window.limit,
      windowMs: window.windowMs,
      nextSlotMs: recent.length >= window.limit ? Math.max(0, window.windowMs - (now - oldest)) : 0,
    };
  });
}

/** Why sending should wait, or null when there is room in every window. */
export function sendLimitReason(now = Date.now()): string | null {
  const blocked = readSendUsage(now).find((window) => window.used >= window.limit);
  if (!blocked) return null;
  const wait = minutesText(blocked.nextSlotMs);
  if (blocked.id === "burst") {
    return `You can send ${blocked.limit} messages every 4 minutes. Try again in about ${wait}.`;
  }
  if (blocked.id === "hour") {
    return `You've sent ${blocked.limit} messages this hour. Try again in about ${wait}.`;
  }
  return `You've sent your ${blocked.limit} messages for the day. Try again in about ${wait}.`;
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
