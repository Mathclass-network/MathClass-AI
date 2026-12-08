import { createFileRoute } from "@tanstack/react-router";

import { jsonResponse } from "@/server/http.server";
import { logPostHog } from "@/server/posthog-logs.server";
import { checkWebBudget } from "@/server/web-budget.server";
import {
  readPage,
  readUserKeys,
  userWebKey,
  webConfigured,
  webSetupHint,
} from "@/server/web.server";

type ReadBody = { url?: unknown; keys?: unknown };

export const Route = createFileRoute("/api/web/read")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: ReadBody;
        try {
          body = (await request.json()) as ReadBody;
        } catch {
          return jsonResponse({ error: "Invalid JSON body." }, 400);
        }

        // Keys saved in Settings spend that person's quota, not the deployment's.
        const keys = readUserKeys(body.keys);
        if (!webConfigured(keys)) return jsonResponse({ error: webSetupHint() }, 503);

        const raw = typeof body.url === "string" ? body.url.trim() : "";
        if (!/^https?:\/\//i.test(raw)) {
          return jsonResponse({ error: "A valid http(s) URL is required." }, 400);
        }

        const limited = userWebKey(keys) ? null : checkWebBudget(request);
        if (limited) {
          return jsonResponse({ error: limited.message }, 429, [], {
            "retry-after": String(Math.ceil(limited.retryAfterMs / 1000)),
          });
        }

        try {
          const source = await readPage(raw, keys);
          if (!source) {
            logPostHog("warn", "web research page unavailable", { operation: "read" });
            return jsonResponse({ error: "That page couldn't be read." }, 404);
          }
          logPostHog("info", "web research page read", { operation: "read" });
          return jsonResponse({ source });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not read that page.";
          logPostHog("error", "web research page read failed", { operation: "read" });
          console.error("[exa] read failed:", message);
          return jsonResponse({ error: message }, 502);
        }
      },
    },
  },
});
