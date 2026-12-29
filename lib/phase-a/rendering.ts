/**
 * Step 12a: Gemini turns the participant's photo into a studio picture of the object, whose background is then
 * removed. This transparent picture is the one clean picture of the object, also for the mechanisms of step B3.
 */
import sharp from "sharp";
import { keyFor, KEY_NAMES, keyOutBackground } from "../cutout";
import { fill, type Settings } from "../settings-defaults";
import { imageUrl, writeImage } from "./store";

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  inline_data?: { mime_type: string; data: string };
}

/**
 * Returns the studio picture as a transparent PNG (max 1600px). Gemini sometimes answers with text only, or on a
 * pale background that can't be removed cleanly, so it gets a second try. Throws with a short reason when that fails too.
 */
export async function drawStudioPicture(cfg: Settings["rendering"], fallbackModel: string, jpeg: Buffer, objectName: string): Promise<Buffer> {
  const draw = async (minLean: number) => keyOutBackground(await askForPicture(cfg, fallbackModel, jpeg, objectName), 1600, { frame: true, minLean });
  return draw(20).catch(() => draw(14));
}

async function askForPicture(cfg: Settings["rendering"], fallbackModel: string, jpeg: Buffer, objectName: string): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is missing in .env.local.");
  const model = cfg.model.trim() || fallbackModel.trim() || process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const colour = KEY_NAMES[await keyFor(jpeg)];
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: fill(cfg.prompt, { object_name: objectName, background_colour: colour }) }, { inline_data: { mime_type: "image/jpeg", data: jpeg.toString("base64") } }] }],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
        ...(cfg.aspectRatio && { imageConfig: { aspectRatio: cfg.aspectRatio } }),
      },
    }),
    signal: AbortSignal.timeout(110_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Gemini: ${j?.error?.message || r.statusText}`);
  const parts: GeminiPart[] = j?.candidates?.[0]?.content?.parts || [];
  const img = parts.find((p) => p.inlineData || p.inline_data);
  const data = img?.inlineData?.data || img?.inline_data?.data;
  if (!data) {
    const why = j?.candidates?.[0]?.finishReason || j?.promptFeedback?.blockReason || "no image returned";
    throw new Error(`Gemini did not return an image (${why}).`);
  }
  return Buffer.from(data, "base64");
}

/** The dark colour behind a transparent studio picture and its labels. */
const STAGE_COLOUR = "#000000";

/** Average colour of the picture's left and right edges, so the label margins blend in. */
async function edgeColour(data: Buffer) {
  try {
    const { data: px, info } = await sharp(data).resize(64, 64, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const sum = [0, 0, 0];
    let count = 0;
    for (let y = 0; y < info.height; y++)
      for (const x of [0, 1, info.width - 2, info.width - 1]) {
        const i = (y * info.width + x) * 3;
        for (let c = 0; c < 3; c++) sum[c] += px[i + c];
        count++;
      }
    return "#" + sum.map((v) => Math.round(v / count).toString(16).padStart(2, "0")).join("");
  } catch {
    return "#000000";
  }
}

/**
 * Makes and saves p<id>_render.png (the photo stays a .jpg). If Gemini fails, the participant's own photo is used instead,
 * so the step never gets stuck; the reason is kept in `note`.
 */
export async function makeRendering(
  cfg: Settings["rendering"],
  imageModel: string,
  n: number,
  pid: 1 | 2,
  original: Buffer,
  objectName: string,
): Promise<{ file: string; url: string; source: "gemini" | "original"; note?: string; w: number; h: number; bg: string; data: Buffer }> {
  let data: Buffer;
  let source: "gemini" | "original" = "gemini";
  let note: string | undefined;
  try {
    data = await drawStudioPicture(cfg, imageModel, original, objectName);
  } catch (e) {
    data = original;
    source = "original";
    note = e instanceof Error ? e.message : String(e);
    console.warn(`[phase-a] studio picture failed for project ${n} p${pid}: ${note}`);
  }
  const file = `p${pid}_render.${source === "gemini" ? "png" : "jpg"}`;
  await writeImage(n, file, data);
  const m = await sharp(data).metadata();
  return { file, url: imageUrl(n, file), source, note, w: m.width ?? 1000, h: m.height ?? 1000, bg: source === "gemini" ? STAGE_COLOUR : await edgeColour(data), data };
}
