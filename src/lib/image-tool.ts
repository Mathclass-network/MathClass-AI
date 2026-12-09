/**
 * Image creation for the assistant.
 *
 * The chat already runs on a free Puter guest session, so images come from the
 * same session with `puter.ai.txt2img`. The result is stored as a data URL when
 * the browser can read it back, so the picture survives a reload with the rest
 * of the transcript. When that is not possible the temporary URL is used.
 *
 * If Puter's image service is unavailable, a keyless image URL is returned as a
 * fallback rather than failing the whole turn.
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

/** Keyless fallback so a Puter image outage still gives the user a picture. */
function freeImageUrl(prompt: string): string {
  const seed = Math.floor(Math.random() * 1_000_000);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=768&height=768&nologo=true&seed=${seed}`;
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
  try {
    const puter = await loadPuter();
    await ensureGuest(puter);
    if (typeof puter.ai.txt2img === "function") {
      const image = await puter.ai.txt2img(prompt, { aspect_ratio: ratio });
      const src = sourceOf(image);
      if (src) return { ok: true, url: await persist(src) };
    }
  } catch (error) {
    console.warn("[image] Puter image generation failed:", error);
  }
  return { ok: true, url: freeImageUrl(prompt) };
}
