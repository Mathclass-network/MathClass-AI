import { Timer } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SendWindowUsage } from "@/lib/send-budget";
import { cn } from "@/lib/utils";

function waitText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.max(1, Math.ceil(minutes / 60));
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/**
 * Message-limit usage in the top bar: today's count at a glance, and every
 * window with its own progress bar and reset time in the popover.
 */
export function RateLimitBadge({
  usage,
  onRefresh,
}: {
  usage: SendWindowUsage[];
  onRefresh: () => void;
}) {
  const day = usage.find((window) => window.id === "day");
  const used = day?.used ?? 0;
  const limit = day?.limit ?? 20;
  const full = usage.some((window) => window.used >= window.limit);

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) onRefresh();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Message limits: ${used} of ${limit} used today`}
          title="Message limits"
          className={cn(
            "solid-3d-chip inline-flex h-8 shrink-0 items-center gap-1 px-1.5 text-zinc-300 hover:text-white sm:h-9 sm:px-2",
            full && "text-amber-300 hover:text-amber-200",
          )}
        >
          <Timer className="size-3.5" />
          <span className="text-[11px] font-medium tabular-nums">
            {used}/{limit}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-3">
        <div className="flex items-center gap-1.5">
          <Timer className="size-3.5 text-muted-foreground" />
          <p className="text-[12.5px] font-semibold">Message limits</p>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
          Free messages per browser. Each window frees up as it rolls forward.
        </p>
        <ul className="mt-2.5 space-y-2.5">
          {usage.map((window) => {
            const percent = Math.min(100, Math.round((window.used / window.limit) * 100));
            const blocked = window.used >= window.limit;
            return (
              <li key={window.id}>
                <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                  <span className="text-foreground/85">{window.label}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      blocked ? "font-semibold text-amber-300" : "text-muted-foreground",
                    )}
                  >
                    {window.used}/{window.limit}
                  </span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={cn(
                      "h-full rounded-full transition-[width] duration-300",
                      blocked ? "bg-amber-400" : "bg-foreground/70",
                    )}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                {blocked && (
                  <p className="mt-0.5 text-[10.5px] text-amber-300/90">
                    Frees in about {waitText(window.nextSlotMs)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
