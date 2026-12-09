/**
 * Browser bridge to Puter.js (https://docs.puter.com/AI/chat/).
 * Uses Puter's temporary (guest) user so visitors never hit a sign-in form.
 * Models carrying a `groq:` or `gemini:` prefix skip Puter and stream through
 * /api/ai/chat instead, where the provider key lives.
 */

import { keyForModel } from "@/lib/api-keys";
import { providerForModel } from "@/lib/providers";

export type ChatRole = "user" | "assistant" | "system";
export type ChatMsg = { role: ChatRole; content: string };

export type ToolCallWire = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ContentPart =
  { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type AgentMessage = {
  role: ChatRole | "tool";
  content?: string | ContentPart[];
  tool_calls?: ToolCallWire[];
  tool_call_id?: string;
  /** Opaque thinking artifacts a provider needs replayed on the next turn. */
  reasoning_details?: unknown[];
};

export type ToolSpec = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

type PuterGlobal = {
  ai: {
    chat: (m: unknown, o?: Record<string, unknown>) => Promise<unknown>;
    listModels?: (provider?: string) => Promise<unknown>;
    txt2img?: (prompt: string, options?: Record<string, unknown>) => Promise<unknown>;
  };
  auth: {
    isSignedIn: () => boolean;
    signIn: (o?: { attempt_temp_user_creation?: boolean }) => Promise<unknown>;
    signOut: () => Promise<unknown>;
    getUser: () => Promise<unknown>;
  };
  kv?: {
    get: (key: string) => Promise<unknown>;
    set: (key: string, value: unknown, options?: { disableSharing?: boolean }) => Promise<boolean>;
  };
};

declare global {
  interface Window {
    puter?: PuterGlobal;
  }
}

let loading: Promise<PuterGlobal> | null = null;

export function loadPuter(): Promise<PuterGlobal> {
  if (typeof window === "undefined") return Promise.reject(new Error("browser only"));
  if (window.puter) return Promise.resolve(window.puter);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.puter.com/v2/";
    script.async = true;
    script.onload = () => {
      const interval = setInterval(() => {
        if (window.puter) {
          clearInterval(interval);
          resolve(window.puter);
        }
      }, 50);
    };
    script.onerror = () => {
      loading = null;
      reject(new Error("Couldn't load the AI. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Live model catalogue from Puter. Returns [] when the SDK or the call is
 * unavailable so callers can fall back to the curated list.
 */
export async function listPuterModels(): Promise<
  { id: string; name?: string; provider?: string }[]
> {
  try {
    const puter = await loadPuter();
    if (!puter.ai.listModels) return [];
    const raw = await puter.ai.listModels();
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((entry) => {
      if (!entry || typeof entry !== "object") return [];
      const record = entry as Record<string, unknown>;
      const id = typeof record["id"] === "string" ? record["id"] : "";
      if (!id) return [];
      const name = typeof record["name"] === "string" ? record["name"] : undefined;
      const provider = typeof record["provider"] === "string" ? record["provider"] : undefined;
      return [{ id, ...(name ? { name } : {}), ...(provider ? { provider } : {}) }];
    });
  } catch {
    return [];
  }
}

/** Make sure a (temporary) Puter user exists. Must be called from a click/keypress. */
export async function ensureGuest(puter: PuterGlobal) {
  if (puter.auth.isSignedIn()) return;
  await puter.auth.signIn({ attempt_temp_user_creation: true });
}

/**
 * Create the temporary Puter user ahead of the first message.
 *
 * Account creation needs a user gesture, and the first send is busy doing other
 * work before it reaches the model, so the session is warmed from a tap instead.
 * Failures are ignored: the send path retries.
 */
export async function primeSession(): Promise<void> {
  try {
    const puter = await loadPuter();
    await ensureGuest(puter);
  } catch {
    // The first message will try again in its own user gesture.
  }
}

type Chunk = {
  type?: string;
  text?: unknown;
  reasoning?: unknown;
  delta?: unknown;
  id?: unknown;
  name?: unknown;
  input?: unknown;
  detail?: unknown;
  message?: unknown;
  error?: unknown;
};

export type TurnEvent =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "tool"; call: { id: string; name: string; input: Record<string, unknown> } };

export type TurnResult = {
  text: string;
  reasoning: string;
  toolCalls: { id: string; name: string; input: Record<string, unknown> }[];
  reasoningDetails: unknown[];
  assistant: AgentMessage;
  aiSpanId: string;
};

export type AiCaptureEvent = "$ai_generation" | "$ai_span";

export type AiTraceContext = {
  sessionId: string;
  traceId: string;
  /** Optional observer for spans; nothing is captured when it is omitted. */
  capture?: (event: AiCaptureEvent, properties: Record<string, unknown>) => void;
};

function stringField(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (typeof record["text"] === "string") return record["text"];
    if (typeof record["thinking"] === "string") return record["thinking"];
  }
  return "";
}

/** Plain text out of a non-streamed Puter response, whatever shape it arrives in. */
export function responseText(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (!raw || typeof raw !== "object") return "";
  const record = raw as Record<string, unknown>;
  const message = record["message"];
  if (typeof message === "string") return message;
  if (message && typeof message === "object") {
    return stringField((message as Record<string, unknown>)["content"]);
  }
  return stringField(record["text"]);
}

export function createAiTraceId(): string {
  return `ai-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function aiError(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Puter AI request failed.";
}

function captureAi(
  context: AiTraceContext,
  event: AiCaptureEvent,
  properties: Record<string, unknown>,
): void {
  try {
    context.capture?.(event, properties);
  } catch {
    // Observability must never affect the model request or its UI.
  }
}

function aiContent(content: AgentMessage["content"]): unknown {
  return content ?? "";
}

function aiMessage(message: AgentMessage): Record<string, unknown> {
  return {
    role: message.role,
    content: aiContent(message.content),
    ...(message.tool_calls ? { tool_calls: message.tool_calls } : {}),
    ...(message.tool_call_id ? { tool_call_id: message.tool_call_id } : {}),
  };
}

export function captureAiGeneration(
  context: AiTraceContext,
  details: {
    spanId: string;
    spanName: string;
    model: string;
    input: AgentMessage[];
    output?: AgentMessage;
    stream: boolean;
    latencyMs: number;
    firstTokenMs?: number;
    tools?: ToolSpec[];
    /** Analytics provider label; Puter when omitted. */
    provider?: string;
    error?: unknown;
  },
): void {
  captureAi(context, "$ai_generation", {
    $ai_trace_id: context.traceId,
    $ai_session_id: context.sessionId,
    $ai_span_id: details.spanId,
    $ai_span_name: details.spanName,
    $ai_model: details.model,
    $ai_provider: details.provider ?? "puter",
    $ai_input: details.input.map(aiMessage),
    ...(details.output ? { $ai_output_choices: [aiMessage(details.output)] } : {}),
    $ai_latency: details.latencyMs / 1000,
    $ai_stream: details.stream,
    ...(details.firstTokenMs !== undefined
      ? { $ai_time_to_first_token: details.firstTokenMs / 1000 }
      : {}),
    ...(details.tools && details.tools.length > 0 ? { $ai_tools: details.tools } : {}),
    ...(details.error ? { $ai_is_error: true, $ai_error: aiError(details.error) } : {}),
  });
}

export function captureAiToolSpan(
  context: AiTraceContext,
  details: {
    parentId: string;
    name: string;
    input: Record<string, unknown>;
    output?: unknown;
    latencyMs: number;
    error?: unknown;
  },
): void {
  captureAi(context, "$ai_span", {
    $ai_trace_id: context.traceId,
    $ai_session_id: context.sessionId,
    $ai_span_id: createAiTraceId(),
    $ai_parent_id: details.parentId,
    $ai_span_name: details.name,
    $ai_input_state: details.input,
    ...(details.output !== undefined ? { $ai_output_state: details.output } : {}),
    $ai_latency: details.latencyMs / 1000,
    ...(details.error ? { $ai_is_error: true, $ai_error: aiError(details.error) } : {}),
  });
}

/** Tidy a model-written title: one line, no quotes or trailing punctuation, capped. */
export function cleanTitle(raw: string): string {
  const line = raw
    .split(/\r?\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
  const stripped = line
    .replace(/^["'“”‘’`*#\s]+/, "")
    .replace(/["'“”‘’`*\s]+$/, "")
    .replace(/[.!?,;:—-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return stripped.slice(0, 52).trim();
}

/**
 * Ask the model for a short thread title. Runs on the same Puter session as the
 * chat; failures are the caller's problem (auto-naming stays silent).
 */
export async function nameChat(
  messages: { role: string; content: string }[],
  model: string,
  ai: AiTraceContext,
): Promise<string> {
  const transcript = messages
    .slice(0, 4)
    .map((message) => `${message.role}: ${message.content.slice(0, 500)}`)
    .join("\n\n");
  if (!transcript.trim()) return "";

  const input: AgentMessage[] = [
    {
      role: "system",
      content:
        "You name chat threads. Reply with the title only: 2-5 words, no quotes, no trailing punctuation, at most 48 characters. Name the topic (what the chat is about), not the fact that it is a chat.",
    },
    { role: "user", content: transcript },
  ];
  const spanId = createAiTraceId();
  const startedAt = performance.now();
  try {
    const title = cleanTitle(await completeText(input, model));
    captureAiGeneration(ai, {
      spanId,
      spanName: "chat_title",
      model,
      input,
      output: { role: "assistant", content: title },
      stream: false,
      latencyMs: performance.now() - startedAt,
    });
    return title;
  } catch (error) {
    captureAiGeneration(ai, {
      spanId,
      spanName: "chat_title",
      model,
      input,
      stream: false,
      latencyMs: performance.now() - startedAt,
      error,
    });
    throw error;
  }
}

/** Tidy one suggested question: single line, no bullets/numbering/quotes. */
export function cleanFollowup(raw: string): string {
  return raw
    .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "")
    .replace(/^["'“”‘’`\s]+/, "")
    .replace(/["'“”‘’`\s]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90)
    .trim();
}

/** Parse the model's reply into at most two follow-up questions. */
export function parseFollowups(raw: string): string[] {
  const text = raw.trim();
  if (!text) return [];

  const candidates: string[] = [];
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start !== -1 && end > start) {
    try {
      const parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string") candidates.push(item);
        }
      }
    } catch {
      // Fall through to the line-by-line parse below.
    }
  }
  if (candidates.length === 0) {
    candidates.push(...text.split(/\r?\n+/));
  }

  const seen = new Set<string>();
  const result: string[] = [];
  for (const candidate of candidates) {
    const question = cleanFollowup(candidate);
    if (question.length < 8) continue;
    const key = question.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(question);
    if (result.length === 2) break;
  }
  return result;
}

/**
 * Ask the model for two follow-up questions the user might tap next. Runs on
 * the same Puter session as the chat; an empty list means "show nothing".
 */
export async function suggestFollowups(
  messages: { role: string; content: string }[],
  model: string,
  ai: AiTraceContext,
): Promise<string[]> {
  const transcript = messages
    .slice(-6)
    .map((message) => `${message.role}: ${message.content.slice(0, 1200)}`)
    .join("\n\n");
  if (!transcript.trim()) return [];

  const input: AgentMessage[] = [
    {
      role: "system",
      content:
        'You write the two follow-up questions a user would most likely ask next in a chat with an AI assistant. Reply with a JSON array of exactly two short questions and nothing else, for example ["Can you give me an example?", "What should I do first?"]. Ground each question in the conversation, keep it under 70 characters, and do not repeat a question already answered.',
    },
    { role: "user", content: transcript },
  ];
  const spanId = createAiTraceId();
  const startedAt = performance.now();
  try {
    const followups = parseFollowups(await completeText(input, model));
    captureAiGeneration(ai, {
      spanId,
      spanName: "chat_followups",
      model,
      input,
      output: { role: "assistant", content: JSON.stringify(followups) },
      stream: false,
      latencyMs: performance.now() - startedAt,
    });
    return followups;
  } catch (error) {
    captureAiGeneration(ai, {
      spanId,
      spanName: "chat_followups",
      model,
      input,
      stream: false,
      latencyMs: performance.now() - startedAt,
      error,
    });
    return [];
  }
}

async function postProvider(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  // A key saved in Settings rides along with the request, so the route bills
  // that owner instead of the deployment and skips its rate limit.
  const apiKey = keyForModel(typeof body["model"] === "string" ? body["model"] : "");
  const response = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, ...(apiKey ? { apiKey } : {}) }),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: unknown };
    const message =
      typeof payload.error === "string" && payload.error
        ? payload.error
        : `The model request failed (${response.status}).`;
    throw new Error(message);
  }
  return response;
}

/** One non-streamed answer, wherever the selected model lives. */
async function completeText(messages: AgentMessage[], model: string): Promise<string> {
  if (providerForModel(model)) {
    const response = await postProvider({ model, messages, stream: false });
    const payload = (await response.json().catch(() => ({}))) as { text?: unknown };
    return typeof payload.text === "string" ? payload.text : "";
  }
  const puter = await loadPuter();
  await ensureGuest(puter);
  const raw = await puter.ai.chat(messages, { model, stream: false });
  return responseText(raw);
}

type ProviderStreamEvent =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "tool"; call: { id: string; name: string; input: Record<string, unknown> } }
  | { type: "done" }
  | { type: "error"; message?: string };

/** One streamed round through the provider proxy (Groq or Google AI Studio). */
async function runProviderRound(
  messages: AgentMessage[],
  options: {
    model: string;
    signal: AbortSignal;
    tools?: ToolSpec[];
    ai: AiTraceContext;
    onEvent: (event: TurnEvent) => void;
  },
): Promise<TurnResult> {
  const provider = providerForModel(options.model);
  if (!provider) throw new Error("That model isn't a provider model.");
  const traceProvider = provider.provider === "gemini" ? "google" : "groq";

  const spanId = createAiTraceId();
  const startedAt = performance.now();
  let firstTokenMs: number | undefined;
  const markFirstToken = () => {
    if (firstTokenMs === undefined) firstTokenMs = performance.now() - startedAt;
  };

  try {
    const response = await postProvider(
      {
        model: options.model,
        messages,
        ...(options.tools && options.tools.length > 0 ? { tools: options.tools } : {}),
        stream: true,
      },
      options.signal,
    );

    let text = "";
    let reasoning = "";
    const toolCalls: TurnResult["toolCalls"] = [];

    const handle = (event: ProviderStreamEvent) => {
      if (event.type === "text") {
        if (!event.text) return;
        markFirstToken();
        text += event.text;
        options.onEvent({ type: "text", text: event.text });
        return;
      }
      if (event.type === "reasoning") {
        if (!event.text) return;
        markFirstToken();
        reasoning += event.text;
        options.onEvent({ type: "reasoning", text: event.text });
        return;
      }
      if (event.type === "tool") {
        if (!event.call?.name) return;
        toolCalls.push(event.call);
        options.onEvent({ type: "tool", call: event.call });
        return;
      }
      if (event.type === "error") {
        throw new Error(event.message || "The model stopped unexpectedly.");
      }
    };

    const reader = response.body?.getReader();
    if (reader) {
      const decoder = new TextDecoder();
      let buffer = "";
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
            if (!payload) continue;
            let event: ProviderStreamEvent;
            try {
              event = JSON.parse(payload) as ProviderStreamEvent;
            } catch {
              continue;
            }
            handle(event);
          }
          boundary = buffer.indexOf("\n\n");
        }
      }
    }

    const assistant: AgentMessage = { role: "assistant", content: text };
    if (toolCalls.length > 0) {
      assistant.tool_calls = toolCalls.map((call) => ({
        id: call.id,
        type: "function" as const,
        function: { name: call.name, arguments: JSON.stringify(call.input) },
      }));
    }

    captureAiGeneration(options.ai, {
      spanId,
      spanName: "chat_round",
      model: options.model,
      provider: traceProvider,
      input: messages,
      output: assistant,
      stream: true,
      latencyMs: performance.now() - startedAt,
      ...(firstTokenMs !== undefined ? { firstTokenMs } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
    });

    return { text, reasoning, toolCalls, reasoningDetails: [], assistant, aiSpanId: spanId };
  } catch (error) {
    captureAiGeneration(options.ai, {
      spanId,
      spanName: "chat_round",
      model: options.model,
      provider: traceProvider,
      input: messages,
      stream: true,
      latencyMs: performance.now() - startedAt,
      ...(firstTokenMs !== undefined ? { firstTokenMs } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
      error,
    });
    throw error;
  }
}

/** One model round, streamed. Tool calls are collected and reported as events. */
export async function runRound(
  messages: AgentMessage[],
  options: {
    model: string;
    signal: AbortSignal;
    tools?: ToolSpec[];
    ai: AiTraceContext;
    onEvent: (event: TurnEvent) => void;
  },
): Promise<TurnResult> {
  if (providerForModel(options.model)) return runProviderRound(messages, options);

  const spanId = createAiTraceId();
  const startedAt = performance.now();
  let firstTokenMs: number | undefined;
  const markFirstToken = () => {
    if (firstTokenMs === undefined) firstTokenMs = performance.now() - startedAt;
  };

  try {
    const puter = await loadPuter();
    await ensureGuest(puter);

    const request: Record<string, unknown> = {
      model: options.model,
      stream: true,
      signal: options.signal,
      normalize: true,
    };
    if (options.tools && options.tools.length > 0) request["tools"] = options.tools;

    const raw = await puter.ai.chat(messages, request);
    let text = "";
    let reasoning = "";
    const toolCalls: TurnResult["toolCalls"] = [];
    const reasoningDetails: unknown[] = [];

    const handleChunk = (chunk: Chunk) => {
      const type = chunk.type;
      if (type === "text") {
        const piece = stringField(chunk.text);
        if (piece) {
          markFirstToken();
          text += piece;
          options.onEvent({ type: "text", text: piece });
        }
        return;
      }
      if (type === "reasoning") {
        const piece =
          stringField(chunk.reasoning) || stringField(chunk.text) || stringField(chunk.delta);
        if (piece) {
          markFirstToken();
          reasoning += piece;
          options.onEvent({ type: "reasoning", text: piece });
        }
        return;
      }
      if (type === "reasoning_detail" && chunk.detail) {
        reasoningDetails.push(chunk.detail);
        return;
      }
      if (type === "tool_use" || type === "tool_call") {
        const name = typeof chunk.name === "string" ? chunk.name : "";
        if (!name) return;
        const input =
          chunk.input && typeof chunk.input === "object"
            ? (chunk.input as Record<string, unknown>)
            : {};
        const id =
          typeof chunk.id === "string"
            ? chunk.id
            : `call_${Math.random().toString(36).slice(2, 10)}`;
        const call = { id, name, input };
        toolCalls.push(call);
        options.onEvent({ type: "tool", call });
        return;
      }
      if (type === "error") {
        const message =
          typeof chunk.message === "string" ? chunk.message : "The model stopped unexpectedly.";
        throw new Error(message);
      }
      // Some providers only send { text } for plain chunks.
      if (typeof chunk.text === "string" && chunk.text) {
        markFirstToken();
        text += chunk.text;
        options.onEvent({ type: "text", text: chunk.text });
      }
    };

    if (raw && typeof raw === "object" && Symbol.asyncIterator in raw) {
      for await (const part of raw as AsyncIterable<Chunk>) {
        if (options.signal.aborted) break;
        handleChunk(part);
      }
    } else {
      const message = (raw as { message?: Record<string, unknown> } | null)?.message;
      if (message) {
        const content = stringField(message["content"]);
        if (content) {
          markFirstToken();
          text += content;
          options.onEvent({ type: "text", text: content });
        }
        const reasoningText = stringField(message["reasoning"]);
        if (reasoningText) {
          markFirstToken();
          reasoning += reasoningText;
          options.onEvent({ type: "reasoning", text: reasoningText });
        }
        const details = message["reasoning_details"];
        if (Array.isArray(details)) reasoningDetails.push(...details);
        const list = Array.isArray(message["tool_calls"]) ? message["tool_calls"] : [];
        for (const entry of list) {
          const record = entry as Record<string, unknown>;
          const fn = (record["function"] ?? {}) as Record<string, unknown>;
          const name = typeof fn["name"] === "string" ? fn["name"] : "";
          if (!name) continue;
          let input: Record<string, unknown> = {};
          try {
            const parsed = JSON.parse(String(fn["arguments"] ?? "{}")) as unknown;
            if (parsed && typeof parsed === "object") input = parsed as Record<string, unknown>;
          } catch {
            input = {};
          }
          const id =
            typeof record["id"] === "string"
              ? record["id"]
              : `call_${Math.random().toString(36).slice(2, 10)}`;
          const call = { id, name, input };
          toolCalls.push(call);
          options.onEvent({ type: "tool", call });
        }
      }
    }

    const assistant: AgentMessage = { role: "assistant", content: text };
    if (toolCalls.length > 0) {
      assistant.tool_calls = toolCalls.map((call) => ({
        id: call.id,
        type: "function" as const,
        function: { name: call.name, arguments: JSON.stringify(call.input) },
      }));
    }
    if (reasoningDetails.length > 0) assistant.reasoning_details = reasoningDetails;

    captureAiGeneration(options.ai, {
      spanId,
      spanName: "chat_round",
      model: options.model,
      input: messages,
      output: assistant,
      stream: true,
      latencyMs: performance.now() - startedAt,
      ...(firstTokenMs !== undefined ? { firstTokenMs } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
    });

    return { text, reasoning, toolCalls, reasoningDetails, assistant, aiSpanId: spanId };
  } catch (error) {
    captureAiGeneration(options.ai, {
      spanId,
      spanName: "chat_round",
      model: options.model,
      input: messages,
      stream: true,
      latencyMs: performance.now() - startedAt,
      ...(firstTokenMs !== undefined ? { firstTokenMs } : {}),
      ...(options.tools ? { tools: options.tools } : {}),
      error,
    });
    throw error;
  }
}
