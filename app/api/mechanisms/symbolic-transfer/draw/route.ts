import { NextResponse } from "next/server";
import { drawSymbolic } from "@/lib/mechanisms/symbolic-transfer-engine";
import type { Feature } from "@/lib/mechanisms/symbolic-transfer";
import type { Params } from "@/lib/mechanisms/types";
import { errorResponse, parseIds } from "../../http";

export const runtime = "nodejs";
export const maxDuration = 120;

const text = (v: unknown, max = 1500) => String(v || "").slice(0, max);

/** Gemini makes one version as a neutral ceramic object. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const params: Params = body.params && typeof body.params === "object" ? body.params : {};
    const features = (v: unknown): Feature[] =>
      (Array.isArray(v) ? v : []).slice(0, 8).map((f: Feature) => ({
        kind: f?.kind === "aesthetic" ? "aesthetic" : "symbolic",
        label: text(f?.label, 80),
        text: text(f?.text, 400),
        ceramic: text(f?.ceramic, 600),
      }));
    const image = await drawSymbolic({
      ids: parseIds(body.ids),
      params,
      features: { A: features(body.features?.A), B: features(body.features?.B) },
      previous: typeof body.previous === "string" && body.previous.startsWith("data:image/") ? body.previous : undefined,
      fromParams: body.fromParams && typeof body.fromParams === "object" ? body.fromParams : undefined,
    });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
