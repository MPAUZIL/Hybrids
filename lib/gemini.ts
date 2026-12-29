import sharp from "sharp";
import { loadSettings } from "./settings-store";

export class GeminiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export interface InlineImage {
  mime: string;
  /** base64, no data: prefix */
  data: string;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  inline_data?: { mime_type: string; data: string };
}

export const dataUrlToInline = (dataUrl: string): InlineImage => {
  const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Invalid image data.");
  return { mime: m[1], data: m[2] };
};

/** Vercel refuses requests and answers over 4.5 MB, and a picture travels as text (a third larger): bigger ones become JPEG. */
const MAX_BASE64 = 3_500_000;

/** One Gemini image call: text + reference images in, one image (data URL) out. */
export async function generateImage(opts: { text: string; images?: InlineImage[]; aspectRatio?: string; /** Gives up after this time. */ timeoutMs?: number }): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("GEMINI_API_KEY is missing. Add it to .env.local and restart the server.", 500);
  const { image: cfg } = await loadSettings();
  // The admin setting wins; GEMINI_IMAGE_MODEL in .env.local is only used if the setting is empty.
  const model = cfg.model.trim() || process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const parts: object[] = [
    { text: opts.text },
    ...(opts.images || []).map((i) => ({ inline_data: { mime_type: i.mime, data: i.data } })),
  ];
  const aspectRatio = opts.aspectRatio ?? cfg.aspectRatio;
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["TEXT", "IMAGE"],
          ...(aspectRatio && { imageConfig: { aspectRatio } }),
        },
      }),
      ...(opts.timeoutMs && { signal: AbortSignal.timeout(opts.timeoutMs) }),
    },
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new GeminiError(`Gemini: ${j?.error?.message || r.statusText}`, r.status === 429 ? 429 : 502);
  const outParts: GeminiPart[] = j?.candidates?.[0]?.content?.parts || [];
  const img = outParts.find((p) => p.inlineData || p.inline_data);
  if (!img) {
    const why = j?.candidates?.[0]?.finishReason || j?.promptFeedback?.blockReason || "no image returned";
    throw new GeminiError(`Gemini did not return an image (${why}). Try again.`);
  }
  const mimeType = img.inlineData?.mimeType || img.inline_data?.mime_type || "image/png";
  const data = img.inlineData?.data || img.inline_data?.data || "";
  if (data.length <= MAX_BASE64) return `data:${mimeType};base64,${data}`;
  const jpg = await sharp(Buffer.from(data, "base64")).resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  return `data:image/jpeg;base64,${jpg.toString("base64")}`;
}
