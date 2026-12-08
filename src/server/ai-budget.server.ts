/**
 * Per-client budget for the /api/ai/chat proxy.
 *
 * The provider keys belong to the deployment, so the endpoint is the bill. A
 * rolling window per forwarded IP (plus a global one) keeps a single tab from
 * draining them while leaving a normal long chat untouched.
 *
 * In-memory on purpose, like the web research budget: each instance keeps its
 * own window, which still bounds a single client.
 */

import { isWindowEmpty, recordHit, type WindowLimit } from "@/lib/rate-limit";
import { clientKey } from "@/server/web-budget.server";

const CLIENT: WindowLimit = { limit: 120, windowMs: 10 * 60_000 };
const GLOBAL: WindowLimit = { limit: 1200, windowMs: 10 * 60_000 };
const MAX_CLIENTS = 4000;

const clients = new Map<string, number[]>();
let globalHits: number[] = [];

function sweep(now: number): void {
  for (const [key, hits] of clients) {
    if (isWindowEmpty(hits, now, CLIENT.windowMs)) clients.delete(key);
  }
}

export type BudgetDenial = { retryAfterMs: number; message: string };

/** Consume one model request, or explain why not. Returns null when it may run. */
export function checkAiBudget(request: Request, now = Date.now()): BudgetDenial | null {
  const key = clientKey(request);
  const client = recordHit(clients.get(key) ?? [], now, CLIENT);
  if (!client.ok) {
    clients.set(key, client.hits);
    const seconds = Math.ceil(client.retryAfterMs / 1000);
    return {
      retryAfterMs: client.retryAfterMs,
      message: `Too many model requests from this connection. Try again in about ${seconds} seconds.`,
    };
  }

  const global = recordHit(globalHits, now, GLOBAL);
  globalHits = global.hits;
  if (!global.ok) {
    const seconds = Math.ceil(global.retryAfterMs / 1000);
    return {
      retryAfterMs: global.retryAfterMs,
      message: `The model endpoint is busy right now. Try again in about ${seconds} seconds.`,
    };
  }

  clients.set(key, client.hits);
  if (clients.size > MAX_CLIENTS) sweep(now);
  return null;
}

/** Test/reset hook: forget every window. */
export function resetAiBudget(): void {
  clients.clear();
  globalHits = [];
}
