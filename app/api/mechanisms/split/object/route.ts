import { NextResponse } from "next/server";
import { makeSplitObject, type StripInfo } from "@/lib/mechanisms/split-object";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Gemini turns the strips, as arranged, into one object. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const arrangement = String(body.arrangement || "");
    if (!arrangement.startsWith("data:image/")) throw new Error("Missing the strips.");
    const strips: StripInfo[] = (Array.isArray(body.strips) ? body.strips : []).slice(0, 20).map((s: StripInfo) => ({
      side: s?.side === "A" ? "A" : "B",
      band: Math.max(1, Math.round(Number(s?.band)) || 1),
      dx: Math.max(-0.5, Math.min(0.5, Number(s?.dx) || 0)),
    }));
    if (!strips.length) throw new Error("No strips.");
    const image = await makeSplitObject({
      ids: parseIds(body.ids),
      arrangement,
      strips,
      pages: Math.max(strips.length, Math.round(Number(body.pages)) || strips.length),
      cuts: Number(body.cuts),
      output: Number(body.output) === 1 ? 1 : 0,
      form: Number(body.form),
      previous: typeof body.previous === "string" && body.previous.startsWith("data:image/") ? body.previous : undefined,
      fromForm: Number(body.fromForm),
    });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
