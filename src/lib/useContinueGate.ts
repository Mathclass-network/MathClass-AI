import { useCallback, useEffect, useRef, useState } from "react";

import { CONTINUE_GATE } from "@/config/continue-gate";
import { gateEveryClicks, openGateLink } from "@/lib/continue-gate";

export type ContinueGate = {
  /** True while the popup is on screen. */
  open: boolean;
  /**
   * Run the action now, or after Continue on every Nth click. Pass
   * `{ openLink: true }` to open the link at the click itself.
   */
  request: (action: () => void, options?: { openLink?: boolean }) => void;
  /** Open the link (once) in a background tab, then run the waiting action. */
  accept: () => void;
  /** Close without opening the link and without running the action. */
  dismiss: () => void;
};

/**
 * The "Continue to chat" popup.
 *
 * It appears on a timer, and on every second click of the send and new chat
 * buttons. A clicked action waits for Continue, so the click is not lost. The
 * new chat button opens the link at the click; send opens it on Continue.
 */
export function useContinueGate(): ContinueGate {
  const [open, setOpen] = useState(false);
  /** Bumped on close, so a full interval starts again. */
  const [round, setRound] = useState(0);
  const pendingRef = useRef<(() => void) | null>(null);
  const clicksRef = useRef(0);
  /** Set when the click that showed the popup already opened the link. */
  const openedRef = useRef(false);

  // The timer popup carries no action, so Continue only opens the link.
  useEffect(() => {
    const interval = CONTINUE_GATE.intervalMs;
    if (!Number.isFinite(interval) || interval <= 0) return;
    const timer = window.setInterval(() => setOpen(true), interval);
    return () => window.clearInterval(timer);
    // `round` is not read here: it only restarts the clock after the popup closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const close = useCallback(() => {
    openedRef.current = false;
    setOpen(false);
    setRound((value) => value + 1);
  }, []);

  const request = useCallback((action: () => void, options?: { openLink?: boolean }) => {
    clicksRef.current += 1;
    if (clicksRef.current % gateEveryClicks() !== 0) {
      action();
      return;
    }
    pendingRef.current = action;
    // The click is the browser's own activation, so the tab opens right here.
    openedRef.current = options?.openLink === true ? openGateLink() : false;
    setOpen(true);
  }, []);

  const accept = useCallback(() => {
    // Never open two tabs for one popup.
    if (!openedRef.current) openGateLink();
    const action = pendingRef.current;
    pendingRef.current = null;
    close();
    action?.();
  }, [close]);

  const dismiss = useCallback(() => {
    pendingRef.current = null;
    close();
  }, [close]);

  return { open, request, accept, dismiss };
}
