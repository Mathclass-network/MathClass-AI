/**
 * Where a chat lives.
 *
 * Every thread has a short random id, so it doubles as its address: `/c/<id>`.
 * The app rewrites the address bar on navigation and reads it back on load.
 */

/** Short, lowercase, DNS-safe. Chat ids from `uid()` already qualify. */
const SLUG = /^[a-z0-9]{5,12}$/;

const RESERVED = new Set(["www", "app", "api", "blog", "admin", "mail", "static"]);

export function isChatSlug(value: string): boolean {
  return SLUG.test(value) && !RESERVED.has(value);
}

/** Path form of a chat address. */
export function chatPath(id: string): string {
  return `/c/${id}`;
}

/** Absolute address of a chat on the current host. */
export function chatUrlFor(id: string | null): string {
  if (typeof window === "undefined") return id ? chatPath(id) : "/";
  return new URL(id ? chatPath(id) : "/", window.location.origin).toString();
}
