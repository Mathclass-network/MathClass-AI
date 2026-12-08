/**
 * Server-side Groq and Google AI Studio calls.
 *
 * Both providers speak the OpenAI chat-completions format, so one adapter covers
 * them. Keys stay in the server environment; the browser only talks to
 * /api/ai/chat. Groq's stream is re-emitted in the app's small event format
 * (`text`, `reasoning`, `tool`, `done`, `error`) so the client has one parser.
 */
import process from "node:process";

import { PROVIDER_ENV, providerForModel, providerLabel, type ApiProvider } from "@/lib/providers";
import type { AgentMessage, ToolSpec } from "@/lib/puter";

const ENDPOINTS: Record<ApiProvider, string> = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
};

/** First non-empty key wins, so GEMINI_API_KEY works as an alias. */
const KEYS: Record<ApiProvider, string[]> = {
  groq: ["GROQ_API_KEY"],
  gemini: ["GOOGLE_AI_STUDIO_API_KEY", "GEMINI_API_KEY"],
};

const MAX_MESSAGES = 120;
const MAX_TOTAL_CHARS = 400_000;
const MAX_TOOLS = 20;

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export function providerSetupHint(provider: ApiProvider): string {
  return `${providerLabel(provider)} isn't configured. Add ${PROVIDER_ENV[provider]} to the deployment's environment variables.`;
}

function keyFor(provider: ApiProvider): string {
  for (const name of KEYS[provider]) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return "";
}

export type ChatRequest = {
  provider: ApiProvider;
  model: string;
  messages: AgentMessage[];
  tools: ToolSpec[];
  stream: boolean;
  /** A key the person saved in Settings, billed to them and exempt from the budget. */
  apiKey?: string;
};

export type ChatRequestError = { error: string };

function isToolSpec(value: unknown): value is ToolSpec {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const fn = record["function"];
  if (record["type"] !== "function" || !fn || typeof fn !== "object") return false;
  const name = (fn as Record<string, unknown>)["name"];
  return typeof name === "string" && name.length > 0;
}

function characterCount(content: AgentMessage["content"]): number {
  if (typeof content === "string") return content.length;
  if (Array.isArray(content)) return JSON.stringify(content).length;
  return 0;
}

/** Validate the model id and bound the request so the endpoint can't be abused. */
export function readChatRequest(raw: unknown): ChatRequest | ChatRequestError {
  if (!raw || typeof raw !== "object") return { error: "A JSON body is required." };
  const body = raw as Record<string, unknown>;

  const model = typeof body["model"] === "string" ? body["model"].trim() : "";
  const parsed = providerForModel(model);
  if (!parsed) return { error: "Pick a Groq or Gemini model for this endpoint." };

  const messages = Array.isArray(body["messages"]) ? body["messages"] : [];
  if (messages.length === 0) return { error: "messages must be a non-empty array." };
  if (messages.length > MAX_MESSAGES) {
    return { error: "This conversation is too long for the model endpoint." };
  }

  const wire: AgentMessage[] = [];
  for (const entry of messages) {
    if (!entry || typeof entry !== "object") {
      return { error: "Every message needs a role and content." };
    }
    const record = entry as Record<string, unknown>;
    const role = record["role"];
    if (role !== "user" && role !== "assistant" && role !== "system" && role !== "tool") {
      return { error: "Every message needs a valid role." };
    }
    const content = record["content"];
    if (
      content !== undefined &&
      content !== null &&
      typeof content !== "string" &&
      !Array.isArray(content)
    ) {
      return { error: "Message content must be text or an array of parts." };
    }
    const message: AgentMessage = { role };
    if (content !== undefined && content !== null) {
      message.content = content as Exclude<AgentMessage["content"], undefined>;
    }
    if (Array.isArray(record["tool_calls"])) {
      message.tool_calls = record["tool_calls"] as NonNullable<AgentMessage["tool_calls"]>;
    }
    if (typeof record["tool_call_id"] === "string" && record["tool_call_id"]) {
      message.tool_call_id = record["tool_call_id"];
    }
    wire.push(message);
  }

  const chars = wire.reduce((total, message) => total + characterCount(message.content), 0);
  if (chars > MAX_TOTAL_CHARS) {
    return { error: "This conversation is too large for the model endpoint." };
  }

  const tools = (Array.isArray(body["tools"]) ? body["tools"] : [])
    .filter(isToolSpec)
    .slice(0, MAX_TOOLS);

  const rawKey = typeof body["apiKey"] === "string" ? body["apiKey"] : "";
  const apiKey = rawKey.replace(/\s+/g, "").slice(0, 200);

  return {
    provider: parsed.provider,
    model: parsed.model,
    messages: wire,
    tools,
    stream: body["stream"] !== false,
    ...(apiKey ? { apiKey } : {}),
  };
}

function wireMessage(message: AgentMessage): Record<string, unknown> {
  return {
    role: message.role,
    content: message.content ?? "",
    ...(message.tool_calls && message.tool_calls.length > 0
      ? { tool_calls: message.tool_calls }
      : {}),
    ...(message.tool_call_id ? { tool_call_id: message.tool_call_id } : {}),
  };
}

type ErrorPayload = { error?: unknown; message?: unknown };

async function upstreamError(
  provider: ApiProvider,
  response: Response,
  ownKey: boolean,
): Promise<ProviderError> {
  const payload = (await response.json().catch(() => null)) as ErrorPayload | null;
  const error = payload?.error;
  const detail =
    typeof error === "string"
      ? error
      : error && typeof error === "object"
        ? String((error as Record<string, unknown>)["message"] ?? "")
        : typeof payload?.message === "string"
          ? payload.message
          : "";

  if (response.status === 401 || response.status === 403) {
    return new ProviderError(
      ownKey
        ? `${providerLabel(provider)} rejected the key saved in Settings. Fix or clear it there to use the shared key.`
        : `${providerLabel(provider)} rejected the API key. Check ${PROVIDER_ENV[provider]} in the environment.`,
      502,
    );
  }
  if (response.status === 429) {
    return new ProviderError(
      ownKey
        ? `${providerLabel(provider)} is rate limiting your key. Top it up in your ${providerLabel(provider)} account, or wait a moment.`
        : `${providerLabel(provider)} is rate limiting this key. Try again in a moment, or pick another model.`,
      429,
    );
  }
  if (response.status === 404) {
    return new ProviderError(
      `${providerLabel(provider)} doesn't offer that model with this key. Pick another model.`,
      404,
    );
  }
  return new ProviderError(
    detail || `${providerLabel(provider)} request failed (${response.status}).`,
    502,
  );
}

async function postProvider(request: ChatRequest, signal?: AbortSignal): Promise<Response> {
  const ownKey = !!request.apiKey?.trim();
  const key = ownKey ? request.apiKey!.trim() : keyFor(request.provider);
  if (!key) throw new ProviderError(providerSetupHint(request.provider), 503);

  const response = await fetch(ENDPOINTS[request.provider], {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: request.model,
      messages: request.messages.map(wireMessage),
      stream: request.stream,
      ...(request.tools.length > 0 ? { tools: request.tools, tool_choice: "auto" } : {}),
    }),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) throw await upstreamError(request.provider, response, ownKey);
  return response;
}

/** One non-streamed completion, used for chat titles and follow-up questions. */
export async function completeProviderReply(
  request: ChatRequest,
  signal?: AbortSignal,
): Promise<string> {
  const response = await postProvider({ ...request, stream: false }, signal);
  const payload = (await response.json().catch(() => ({}))) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = payload.choices?.[0]?.message?.content;
  return typeof content === "string" ? content : "";
}

const encoder = new TextEncoder();

function event(payload: unknown): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);
}

type Delta = {
  content?: unknown;
  reasoning?: unknown;
  reasoning_content?: unknown;
  tool_calls?: unknown;
};

type Chunk = {
  choices?: { delta?: Delta; finish_reason?: unknown }[];
  error?: unknown;
};

type PendingCall = { id: string; name: string; arguments: string };

export async function streamProviderReply(
  request: ChatRequest,
  signal?: AbortSignal,
): Promise<Response> {
  const upstream = await postProvider({ ...request, stream: true }, signal);
  if (!upstream.body) {
    throw new ProviderError(`${providerLabel(request.provider)} returned an empty stream.`, 502);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const calls = new Map<number, PendingCall>();
  let buffer = "";

  const flushCalls = (enqueue: (chunk: Uint8Array) => void) => {
    for (const call of calls.values()) {
      if (!call.name) continue;
      let input: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(call.arguments || "{}") as unknown;
        if (parsed && typeof parsed === "object") input = parsed as Record<string, unknown>;
      } catch {
        input = {};
      }
      enqueue(
        event({
          type: "tool",
          call: {
            id: call.id || `call_${Math.random().toString(36).slice(2, 10)}`,
            name: call.name,
            input,
          },
        }),
      );
    }
    calls.clear();
  };

  const handleChunk = (chunk: Chunk, enqueue: (chunk: Uint8Array) => void) => {
    if (chunk.error) {
      const message =
        typeof chunk.error === "string"
          ? chunk.error
          : String((chunk.error as Record<string, unknown>)?.["message"] ?? "") ||
            "The model stopped unexpectedly.";
      throw new Error(message);
    }

    const delta = chunk.choices?.[0]?.delta;
    if (!delta) return;

    if (typeof delta.content === "string" && delta.content) {
      enqueue(event({ type: "text", text: delta.content }));
    }
    const reasoning =
      typeof delta.reasoning === "string"
        ? delta.reasoning
        : typeof delta.reasoning_content === "string"
          ? delta.reasoning_content
          : "";
    if (reasoning) enqueue(event({ type: "reasoning", text: reasoning }));

    const parts = Array.isArray(delta.tool_calls) ? delta.tool_calls : [];
    parts.forEach((part, position) => {
      if (!part || typeof part !== "object") return;
      const record = part as {
        index?: unknown;
        id?: unknown;
        function?: { name?: unknown; arguments?: unknown };
      };
      const index = typeof record.index === "number" ? record.index : position;
      const current = calls.get(index) ?? { id: "", name: "", arguments: "" };
      if (typeof record.id === "string" && record.id) current.id = record.id;

      const name = record.function?.name;
      if (typeof name === "string" && name) {
        current.name = current.name && name.startsWith(current.name) ? name : current.name + name;
      }
      const args = record.function?.arguments;
      if (typeof args === "string") current.arguments += args;
      else if (args && typeof args === "object") current.arguments += JSON.stringify(args);
      calls.set(index, current);
    });
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enqueue = (chunk: Uint8Array) => controller.enqueue(chunk);
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            for (const line of block.split("\n")) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              let chunk: Chunk;
              try {
                chunk = JSON.parse(payload) as Chunk;
              } catch {
                continue;
              }
              handleChunk(chunk, enqueue);
            }
            boundary = buffer.indexOf("\n\n");
          }
        }

        flushCalls(enqueue);
        enqueue(event({ type: "done" }));
        controller.close();
      } catch (error) {
        const message =
          error instanceof Error && error.message ? error.message : "The model stream stopped.";
        try {
          enqueue(event({ type: "error", message }));
        } catch {
          // The client already went away.
        }
        controller.close();
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // Already released by a cancel.
        }
      }
    },
    cancel() {
      void reader.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
