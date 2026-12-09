import { useRef } from "react";
import { ArrowRight } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { gateLink } from "@/lib/continue-gate";

/**
 * The "Continue to chat" popup: a timer brings it up, and every second click of
 * the send and new chat buttons waits behind it.
 */
export function ContinueGate({
  open,
  onContinue,
  onDismiss,
}: {
  open: boolean;
  onContinue: () => void;
  onDismiss: () => void;
}) {
  const hasLink = gateLink() !== null;
  const continueRef = useRef<HTMLButtonElement>(null);

  // Radix waits for the exit animation before it removes the dialog. With reduced
  // motion that animation can never finish, leaving a closed popup on screen, so
  // the popup is unmounted the moment it closes.
  if (!open) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onDismiss();
      }}
    >
      <DialogContent
        className="max-w-[380px] gap-0 border-border p-0 shadow-xl"
        onOpenAutoFocus={(event) => {
          // Enter continues the work, so Continue takes the focus, not "Not now".
          event.preventDefault();
          continueRef.current?.focus();
        }}
      >
        <div className="border-b border-border/70 px-4 py-3">
          <DialogTitle className="text-[14.5px] font-semibold tracking-tight">
            Continue to chat
          </DialogTitle>
          <DialogDescription className="mt-0.5 text-[11.5px] text-muted-foreground">
            {hasLink
              ? "Continue opens a link in a background tab, then finishes what you clicked."
              : "Continue carries on with what you clicked."}
          </DialogDescription>
        </div>
        <div className="flex items-center justify-end gap-1.5 px-4 py-3">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg px-2.5 py-1.5 text-[12px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Not now
          </button>
          <button
            ref={continueRef}
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Continue
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
