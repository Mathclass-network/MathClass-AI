import { createFileRoute } from "@tanstack/react-router";

import { SITE_DESCRIPTION, SITE_NAME, requestBase } from "@/lib/seo";

function renderLlmsTxt(base: string): string {
  return `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a general-purpose AI chat agent. It can research the web, read images,
draw charts and remember what you tell it across chats. Every step the assistant takes is
shown in the open, so each answer can be traced back to the sources behind it.

## Pages

- [${SITE_NAME}](${base}/): Open the chat and ask anything.
- [Plans](${base}/upgrade): Free and Starter plans.
`;
}

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: ({ request }) =>
        new Response(renderLlmsTxt(requestBase(request)), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=0, s-maxage=3600",
          },
        }),
    },
  },
});
