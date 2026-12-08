import { createFileRoute } from "@tanstack/react-router";

import { checkAiBudget } from "@/server/ai-budget.server";
import {
  ProviderError,
  completeProviderReply,
  readChatRequest,
  streamProviderReply,
} from "@/server/ai.server";
import { jsonResponse } from "@/server/http.server";

export const Route = createFileRoute("/api/ai/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return jsonResponse({ error: "Invalid JSON body." }, 400);
        }

        const chat = readChatRequest(raw);
        if ("error" in chat) return jsonResponse({ error: chat.error }, 400);

        // A key saved in Settings spends that person's quota, so the shared
        // budget only applies to requests that use the deployment key.
        const limited = chat.apiKey ? null : checkAiBudget(request);
        if (limited) {
          return jsonResponse({ error: limited.message }, 429, [], {
            "retry-after": String(Math.ceil(limited.retryAfterMs / 1000)),
          });
        }

        try {
          if (chat.stream) return await streamProviderReply(chat, request.signal);
          return jsonResponse({ text: await completeProviderReply(chat, request.signal) });
        } catch (error) {
          const status = error instanceof ProviderError ? error.status : 502;
          const message =
            error instanceof Error && error.message ? error.message : "The model request failed.";
          console.error("[ai] provider request failed:", message);
          return jsonResponse({ error: message }, status);
        }
      },
    },
  },
});
