/**
 * Sponsor gate.
 *
 * The app is free to use, and the sponsor link is what pays for it. The gate
 * opens on its own every five minutes, and once the reader has clicked through a
 * stretch of controls, so it never appears twice in quick succession.
 *
 * The link opens in a new tab on a real click, so pop-up blockers stay quiet and
 * the transcript behind the dialog is untouched.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, Megaphone } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export const AD_URL = "https://asiafilm.org/4/a4cde414575965d242593c10e8c5b999";

/** Every five minutes the gate comes back around. */
const AD_INTERVAL_MS = 5 * 60 * 1000;
/** A run of real clicks also brings it up, so light readers still chip in. */
const CLICKS_BETWEEN_ADS = 15;
/** Never stack two gates on top of each other. */
const QUIET_MS = 60 * 1000;

export function AdGate() {
  const [open, setOpen] = useState(false);
  const clicksRef = useRef(0);
  const shownAtRef = useRef(0);

  const openGate = useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    const now = Date.now();
    if (now - shownAtRef.current < QUIET_MS) return;
    shownAtRef.current = now;
    clicksRef.current = 0;
    setOpen(true);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(openGate, AD_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [openGate]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      // Clicks on the gate itself never count toward the next one.
      if (target.closest("[data-ad-gate]")) return;
      if (!target.closest("button, a[href], [role='button'], [role='menuitem']")) return;
      clicksRef.current += 1;
      if (clicksRef.current >= CLICKS_BETWEEN_ADS) openGate();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [openGate]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        data-ad-gate=""
        className="max-w-[420px] gap-0 overflow-hidden border-border p-0 shadow-xl sm:rounded-[22px]"
        aria-describedby="ad-gate-description"
      >
        <div className="flex items-center gap-2 border-b border-border/70 px-5 py-4">
          <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-primary">
            <Megaphone className="size-4" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-[15px] font-semibold leading-tight">
              Continue to chat
            </DialogTitle>
            <DialogDescription
              id="ad-gate-description"
              className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground"
            >
              Chat stays free thanks to our sponsor. Tap below to keep going.
            </DialogDescription>
          </div>
        </div>

        <div className="space-y-3 px-5 py-5">
          <a
            href={AD_URL}
            target="_blank"
            rel="noopener noreferrer sponsored"
            onClick={() => setOpen(false)}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-zinc-200 active:scale-[0.98]"
          >
            Continue to chat
            <ArrowUpRight className="size-4" strokeWidth={2.2} />
          </a>
          <p className="break-all text-center text-[10.5px] leading-relaxed text-muted-foreground/80">
            {AD_URL}
          </p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mx-auto block text-[11.5px] text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
          >
            Maybe later
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
