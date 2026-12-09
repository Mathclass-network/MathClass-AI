import { CONTINUE_GATE } from "@/config/continue-gate";

/** The configured link as an absolute http(s) address, or null when unset. */
export function gateLink(): string | null {
  const raw = CONTINUE_GATE.link.trim();
  if (!raw) return null;
  // A bare "example.com" would otherwise resolve against this site.
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Open the configured link in a background tab.
 *
 * Call it from a click handler: the click is the browser's own activation, so
 * no popup blocker gets in the way. Most browsers keep this page in front; if
 * one focuses the new tab, the popup still closes and the action still runs.
 */
export function openGateLink(): boolean {
  const href = gateLink();
  if (!href || typeof document === "undefined") return false;
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  return true;
}

/** Every Nth click shows the popup. Always 1 or more, so clicks always act. */
export function gateEveryClicks(): number {
  const every = Math.floor(CONTINUE_GATE.everyClicks);
  return Number.isFinite(every) && every > 1 ? every : 1;
}
