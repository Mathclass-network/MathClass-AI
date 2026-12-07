# Chat Studio

A ChatGPT-style AI chat agent. It researches the web, reads images, draws charts, asks clarifying questions and remembers what matters, and it shows its reasoning and every tool it uses as the answer is built.

- **Visible Work**: The AI's reasoning streams in as faint inline text, and every tool it uses (web search, page reads, memory) is listed with live status and timing.
- **Web Research**: The assistant can search the web and read pages, then cite its sources inline.
- **Charts on Request**: The assistant can generate line, bar, area, or pie charts by emitting a validated `chart` block, rendered with Recharts.
- **Memory**: Durable facts you share are remembered across chats, stored in your browser.
- **Tone Presets and Custom Modes**: Choose Balanced, Analyst, Explain or Straight Talk, or write your own answer mode. Your preference is saved in your browser.
- **Model Picker**: Select from a curated list of AI models, with access to Puter's full catalog via `puter.ai.listModels()`. Copy, regenerate and feedback are available for every response.
- **No AI Key Required**: Powered by [Puter.js](https://developer.puter.com), the app uses temporary guest sessions for AI inference, so you can start chatting without signing in or providing an API key.

## Environment Variables

| Variable                                                         | Required    | Value                                                       |
| :--------------------------------------------------------------- | :---------- | :---------------------------------------------------------- |
| `EXA_API_KEY`                                                    | Recommended | Enables web search and page reading through Exa.            |
| `TAVILY_API_KEY`                                                 | No          | Fallback web search provider.                               |
| `VITE_SITE_URL`                                                  | No          | Canonical origin of your deployment, used for SEO links.    |
| `VITE_CHAT_DOMAIN`                                               | No          | Gives each chat its own subdomain, e.g. `chat.example.com`. |
| `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` / `VITE_PUBLIC_POSTHOG_HOST` | No          | PostHog analytics.                                          |

There is **no OpenAI key to set**: AI model calls use Puter's guest session.

## Development

1.  Install dependencies:
    ```sh
    bun install
    ```
2.  Start the development server:
    ```sh
    bun run dev
    ```
3.  Run tests and type-checking:
    ```sh
    bun run test
    bunx tsc -b --noEmit
    ```

## Notes

- Chat history is saved only in your browser's `localStorage`, or in your Puter account if you turn on cloud sync.
- AI can make mistakes. Check important information.
