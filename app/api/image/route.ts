import { NextResponse } from "next/server";
import { parseObjects } from "@/lib/validate";
import { fill } from "@/lib/settings-defaults";
import { loadSettings } from "@/lib/settings-store";

export const runtime = "nodejs";
export const maxDuration = 120;

const b64 = (dataUrl: string) => dataUrl.split(",")[1];
const mime = (dataUrl: string) => dataUrl.slice(5, dataUrl.indexOf(";"));

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  inline_data?: { mime_type: string; data: string };
}

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is missing. Add it to .env.local and restart the server." },
      { status: 500 },
    );
  }
  try {
    const body = await req.json();
    const objects = parseObjects(body.objects);
    const imagePrompt = String(body.prompt || "").slice(0, 6000);
    if (!imagePrompt) throw new Error("Missing image prompt.");

    const { image: cfg } = await loadSettings();
    // The admin setting wins; GEMINI_IMAGE_MODEL in .env.local is only used if the setting is empty.
    const model = cfg.model.trim() || process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
    const text = fill(cfg.promptTemplate, {
      image_prompt: imagePrompt,
      title: String(body.title || ""),
      concept: String(body.concept || ""),
    });
    const parts: object[] = [{ text }];
    if (cfg.sendPhotos) {
      parts.push(
        { inline_data: { mime_type: mime(objects.A.img), data: b64(objects.A.img) } },
        { inline_data: { mime_type: mime(objects.B.img), data: b64(objects.B.img) } },
      );
    }
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"],
            ...(cfg.aspectRatio && { imageConfig: { aspectRatio: cfg.aspectRatio } }),
          },
        }),
      },
    );
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = j?.error?.message || r.statusText;
      return NextResponse.json({ error: `Gemini: ${msg}` }, { status: r.status === 429 ? 429 : 502 });
    }
    const outParts: GeminiPart[] = j?.candidates?.[0]?.content?.parts || [];
    const img = outParts.find((p) => p.inlineData || p.inline_data);
    if (!img) {
      const why = j?.candidates?.[0]?.finishReason || j?.promptFeedback?.blockReason || "no image returned";
      return NextResponse.json(
        { error: `Gemini did not return an image (${why}). Try again or adjust the answers.` },
        { status: 502 },
      );
    }
    const mimeType = img.inlineData?.mimeType || img.inline_data?.mime_type || "image/png";
    const data = img.inlineData?.data || img.inline_data?.data;
    return NextResponse.json({ image: `data:${mimeType};base64,${data}` });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
