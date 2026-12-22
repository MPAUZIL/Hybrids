import { NextResponse } from "next/server";
import { parseObjects } from "@/lib/validate";
import { fill } from "@/lib/settings-defaults";
import { loadSettings } from "@/lib/settings-store";
import { dataUrlToInline, GeminiError, generateImage } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const objects = parseObjects(body.objects);
    const imagePrompt = String(body.prompt || "").slice(0, 6000);
    if (!imagePrompt) throw new Error("Missing image prompt.");

    const { image: cfg } = await loadSettings();
    const text = fill(cfg.promptTemplate, {
      image_prompt: imagePrompt,
      title: String(body.title || ""),
      concept: String(body.concept || ""),
    });
    const images = cfg.sendPhotos ? [dataUrlToInline(objects.A.img), dataUrlToInline(objects.B.img)] : [];
    return NextResponse.json({ image: await generateImage({ text, images }) });
  } catch (e) {
    const status = e instanceof GeminiError ? e.status : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status });
  }
}
