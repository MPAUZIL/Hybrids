import { NextResponse } from "next/server";
import { drawNegotiation } from "@/lib/mechanisms/negotiation-engine";
import { errorResponse, parseIds } from "../../http";
import { parseAxes, parseImage, parseParams } from "../body";

export const runtime = "nodejs";
export const maxDuration = 120;

/** Gemini draws one version from the balance on the sliders. */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const image = await drawNegotiation({
      ids: parseIds(body.ids),
      params: parseParams(body.params),
      axes: parseAxes(body.axes),
      previous: parseImage(body.previous),
      fromParams: body.fromParams && typeof body.fromParams === "object" ? body.fromParams : undefined,
    });
    return NextResponse.json({ image });
  } catch (e) {
    return errorResponse(e);
  }
}
