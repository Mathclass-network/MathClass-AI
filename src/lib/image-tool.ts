/**
 * Image creation for the assistant.
 *
 * The keyless Pollinations service is tried first, so a visitor can make a
 * picture without a Puter account, an API key or any sign-in. If that service
 * is down, Puter's free guest session is the fallback.
 *
 * A picture is re-encoded into the transcript (a bounded WebP data URL) when
 * the browser can read it back, so it survives a reload with the rest of the
 * chat. When that is not possible, the image URL is used directly.
 */

import { prepareImage } from "@/lib/image";
import { ensureGuest, loadPuter, type ToolSpec } from "@/lib/puter";

export const imageTools: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "create_image",
      description:
        "Create a new image from a text description and show it in the chat. Use it when the user asks you to draw, design, illustrate or generate a picture, logo concept, scene or character. Do not use it for charts or diagrams that a chart block or text can cover.",
      parameters: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description:
              "A rich visual description: subject, setting, style, light and colours. Do not ask for words or letters inside the image unless the user wants them.",
          },
          aspect_ratio: {
            type: "string",
            enum: ["1:1", "16:9", "9:16", "4:3", "3:4"],
            description: "Shape of the image. Default 1:1.",
          },
        },
        required: ["prompt"],
      },
    },
  },
];

const RATIOS = new Set(["1:1", "16:9", "9:16", "4:3", "3:4"]);

const RATIO_SIZE: Record<string, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1280, height: 720 },
  "9:16": { width: 720, height: 1280 },
  "4:3": { width: 1024, height: 768 },
  "3:4": { width: 768, height: 1024 },
};

export function isImageTool(name: string): boolean {
  return name === "create_image";
}

/** Trace labels for the activity trace. */
export function describeImageTool(
  _name: string,
  input: Record<string, unknown>,
): { label: string; detail?: string } {
  const prompt = typeof input["prompt"] === "string" ? input["prompt"].trim() : "";
  return { label: "Creating an image", ...(prompt ? { detail: prompt } : {}) };
}

export type GeneratedImage = { ok: true; url: string } | { ok: false; error: string };

/** Best effort: keep the picture inside this browser's transcript. */
async function persist(src: string): Promise<string> {
  if (src.startsWith("data:image/")) return src;
  try {
    const response = await fetch(src);
    if (!response.ok) return src;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return src;
    return await prepareImage(new File([blob], "generated-image", { type: blob.type }));
  } catch {
    return src;
  }
}

/** Keyless image URL: no account, no key, no token. */
function freeImageUrl(prompt: string, ratio: string): string {
  const { width, height } = RATIO_SIZE[ratio] ?? RATIO_SIZE["1:1"]!;
  const seed = Math.floor(Math.random() * 1_000_000);
  const query = new URLSearchParams({
    width: String(width),
    height: String(height),
    nologo: "true",
    seed: String(seed),
  });
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${query.toString()}`;
}

/** The account-free path. Returns null when the service did not answer. */
async function fromFreeService(prompt: string, ratio: string): Promise<GeneratedImage | null> {
  const url = freeImageUrl(prompt, ratio);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn("[image] Free image service returned", response.status);
      return null;
    }
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return null;
    try {
      const file = new File([blob], "generated-image", { type: blob.type });
      return { ok: true, url: await prepareImage(file) };
    } catch {
      return { ok: true, url };
    }
  } catch (error) {
    console.warn("[image] Free image service fetch failed:", error);
    return null;
  }
}

function sourceOf(image: unknown): string {
  if (typeof image === "string") return image;
  if (image && typeof image === "object") {
    const record = image as { src?: unknown; valueOf?: () => unknown };
    if (typeof record.src === "string" && record.src) return record.src;
    if (typeof record.valueOf === "function") {
      const value = record.valueOf();
      if (typeof value === "string") return value;
    }
  }
  return "";
}

/** One image for the chat. Never throws: the caller reports the error text. */
export async function generateImage(prompt: string, aspectRatio: string): Promise<GeneratedImage> {
  const ratio = RATIOS.has(aspectRatio) ? aspectRatio : "1:1";

  const free = await fromFreeService(prompt, ratio);
  if (free) return free;

  // Fallback only: this path may create a Puter guest session.
  try {
    const puter = await loadPuter();
    await ensureGuest(puter);
    if (typeof puter.ai.txt2img === "function") {
      const { width, height } = RATIO_SIZE[ratio]!;
      const image = await puter.ai.txt2img(prompt, { width, height });
      const src = sourceOf(image);
      if (src) return { ok: true, url: await persist(src) };
    }
  } catch (error) {
    console.warn("[image] Puter image generation failed:", error);
  }

  return {
    ok: false,
    error:
      "Couldn't make that image. The free image service is busy and Puter didn't answer. Try again in a moment.",
  };
}
