# Chat Studio

A ChatGPT-style AI chat agent. It researches the web, reads and makes images, draws charts, asks clarifying questions and remembers what matters, and it shows its reasoning and every tool it uses as the answer is built.

- **Visible Work**: The AI's reasoning streams in as faint inline text, and every tool it uses (web search, page reads, memory, image creation) is listed with live status and timing. The finished trace folds away; click the heading to open it again.
- **Web Research**: The assistant can search the web and read pages, then cite its sources inline.
- **Images on Request**: The assistant can create a picture from a description with the `create_image` tool. Images use the keyless Pollinations service, so no account or API key is needed; Puter's free guest session is the fallback.
- **Charts on Request**: The assistant can generate line, bar, area, or pie charts by emitting a validated `chart` block, rendered with Recharts.
- **Memory**: Durable facts you share are remembered across chats, stored in your browser.
- **Tone Presets and Custom Modes**: Choose Balanced, Analyst, Explain or Straight Talk, or write your own answer mode. Your preference is saved in your browser.
- **Model Picker**: Select from a curated list of AI models — including Groq and Google AI Studio models when their keys are set — with access to Puter's full catalog via `puter.ai.listModels()`. Copy, regenerate and feedback are available for every response.
- **Sign in with Puter**: One button in the top bar signs in to a real Puter account, so chats sync across devices. Guests can chat without signing in.
- **Message Limits**: Free messages are 2 every 4 minutes, 8 an hour and 20 a day. The top bar shows today's count and every window's usage in one click.
- **No AI Key Required**: Powered by [Puter.js](https://developer.puter.com), the app uses temporary guest sessions for AI inference, so you can start chatting without signing in or providing an API key. Adding a Groq or Google AI Studio key routes those models directly instead.

## Environment Variables

| Variable                   | Required    | Value                                                                |
| :------------------------- | :---------- | :------------------------------------------------------------------- |
| `EXA_API_KEY`              | Recommended | Enables web search and page reading through Exa.                     |
| `TAVILY_API_KEY`           | No          | Fallback web search provider.                                        |
| `GROQ_API_KEY`             | No          | Enables the Groq models (`groq:…`).                                  |
| `GOOGLE_AI_STUDIO_API_KEY` | No          | Enables the Gemini models (`gemini:…`). `GEMINI_API_KEY` also works. |

There is **no OpenAI key to set**: AI model calls use Puter's guest session unless you pick a provider model below.

## Direct model providers

Models with a provider prefix skip Puter and call the provider's API from the server, so the keys never reach the browser. The app talks to its own `/api/ai/chat` route, which streams text, reasoning and tool calls back exactly like the Puter path.

| Model id                       | Provider         | Key                        |
| :----------------------------- | :--------------- | :------------------------- |
| `groq:llama-3.3-70b-versatile` | Groq             | `GROQ_API_KEY`             |
| `groq:openai/gpt-oss-120b`     | Groq             | `GROQ_API_KEY`             |
| `gemini:gemini-2.5-flash`      | Google AI Studio | `GOOGLE_AI_STUDIO_API_KEY` |
| `gemini:gemini-2.5-pro`        | Google AI Studio | `GOOGLE_AI_STUDIO_API_KEY` |
| `gemini:gemini-2.5-flash-lite` | Google AI Studio | `GOOGLE_AI_STUDIO_API_KEY` |

Create the keys at [console.groq.com/keys](https://console.groq.com/keys) and [aistudio.google.com/apikey](https://aistudio.google.com/app/apikey), then add them to the deployment:

- **Cloudflare Workers**: Settings → Variables and Secrets → add `GROQ_API_KEY` and `GOOGLE_AI_STUDIO_API_KEY` as secrets.
- **Vercel**: Project → Settings → Environment Variables.

Never put a key in a `VITE_`-prefixed variable: those are bundled into the browser. The route only accepts the model ids above (anything else is rejected), and a rolling per-client budget bounds how many requests one visitor can send.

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

- Chat history is saved only in your browser's `localStorage`, or in your Puter account if you sign in.
- Message limits are stored in this browser. Your own Groq, Gemini, Exa or Tavily key lifts them, because those calls spend your quota.
- AI can make mistakes. Check important information.
