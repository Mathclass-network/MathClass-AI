import { useCallback, useEffect, useRef, useState } from "react";

import { CONTINUE_GATE } from "@/config/continue-gate";
import { gateEveryClicks, openGateLink } from "@/lib/continue-gate";

export type ContinueGate = {
  /** True while the popup is on screen. */
  open: boolean;
  /** Run the action now, or after Continue on every Nth click. */
  request: (action: () => void) => void;
  /** Open the link in a background tab, then run the waiting action. */
  accept: () => void;
  /** Close without opening the link and without running the action. */
  dismiss: () => void;
};

/**
 * The "Continue to chat" popup.
 *
 * It appears on a timer, and on every second click of the send and new chat
 * buttons. A clicked action waits for Continue, so the click is not lost.
 */
export function useContinueGate(): ContinueGate {
  const [open, setOpen] = useState(false);
  /** Bumped on close, so a full interval starts again. */
  const [round, setRound] = useState(0);
  const pendingRef = useRef<(() => void) | null>(null);
  const clicksRef = useRef(0);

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
    setOpen(false);
    setRound((value) => value + 1);
  }, []);

  const request = useCallback((action: () => void) => {
    clicksRef.current += 1;
    if (clicksRef.current % gateEveryClicks() !== 0) {
      action();
      return;
    }
    pendingRef.current = action;
    setOpen(true);
  }, []);

  const accept = useCallback(() => {
    openGateLink();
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
